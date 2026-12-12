import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTROL, verifyLookup, verifyDetails, runProviderChecks } from '../scripts/provider-verification.mjs';
import { validGeometry, containsPoint } from '../shared/geography.mjs';
const location = { lat: CONTROL.lat, lng: CONTROL.lng };
const federal = { id: 'federal', chamber: 'congress', federal: true, bioguide: CONTROL.bioguide, district: 'FL-21' };
const state = { id: 'state', chamber: 'senate', federal: false, district: '29' };
const lookup = () => ({ location, people: [state, federal] });
const polygon = { type: 'Polygon', coordinates: [[[-81, 27], [-80, 27], [-80, 28], [-81, 28], [-81, 27]]] };
const detail = person => {
  const expected = person.federal ? CONTROL : CONTROL.state;
  return { person_id: person.id, bills: [], bill_error: null, bills_fetched: true, bill_provider: person.federal ? 'Congress.gov' : 'OpenStates', boundary_error: null, boundary: { vintage: expected.vintage, geometry: { type: 'FeatureCollection', features: [{ properties: { BASENAME: expected.district, GEOID: expected.geoid }, geometry: structuredClone(polygon) }] } } };
};
const now = Date.parse('2026-12-11T12:00:00Z');
test('required state/federal paths allow legitimate empty bills only after successful provenance checks', async () => {
  const calls = [];
  const fetcher = async (input, options) => {
    const path = new URL(input).pathname; calls.push(path);
    if (path === '/api/health') return Response.json({ provider_checks_performed: false, configuration: { openstates_key_present: true, congress_key_present: true } });
    if (path === '/api/lookup') return Response.json(lookup());
    const id = JSON.parse(options.body).id; calls.push(id); return Response.json(detail(id === federal.id ? federal : state));
  };
  const result = await runProviderChecks('https://fixture.test', fetcher, now);
  assert(result.passed && result.federalCoverage); assert(calls.includes('federal')); assert(calls.includes('state'));
});
for (const [name, change] of [
  ['state-only false green', r => { r.people = [state]; }],
  ['wrong Bioguide', r => { r.people[1].bioguide = 'X000000'; }],
  ['missing Bioguide', r => { delete r.people[1].bioguide; }],
  ['wrong district', r => { r.people[1].district = 'FL-20'; }],
  ['wrong state district', r => { r.people[0].district = '30'; }],
  ['no separate federal request possible', r => { r.people[1].id = r.people[0].id; }],
  ['wrong point', r => { r.location.lat = 0; }],
  ['confirmation needed', r => { r.requires_confirmation = true; }],
]) test(`rejects ${name}`, () => { const r = structuredClone(lookup()); change(r); assert.throws(() => verifyLookup(r, now)); });
test('rejects expired controls', () => assert.throws(() => verifyLookup(lookup(), Date.parse(CONTROL.validUntil))));
for (const [name, change] of [
  ['empty collection', d => { d.boundary.geometry.features = []; }],
  ['wrong district geometry', d => { d.boundary.geometry.features[0].properties.BASENAME = '20'; }],
  ['wrong GEOID', d => { d.boundary.geometry.features[0].properties.GEOID = '0021'; }],
  ['wrong vintage', d => { d.boundary.vintage = '120th Congress'; }],
  ['no fetch', d => { d.bills_fetched = false; }],
  ['wrong provider', d => { d.bill_provider = 'OpenStates'; }],
  ['provider failure', d => { d.bill_error = 'Unavailable'; }],
  ['wrong person', d => { d.person_id = 'state'; }],
  ['out of range', d => { d.boundary.geometry.features[0].geometry.coordinates[0][1][0] = 181; }],
  ['unclosed ring', d => { d.boundary.geometry.features[0].geometry.coordinates[0].pop(); }],
  ['point outside', d => { d.boundary.geometry.features[0].geometry.coordinates[0] = [[0,0],[1,0],[1,1],[0,1],[0,0]]; }],
  ['wrong bill URL', d => { d.bills = [{ id: 'x', identifier: 'x', url: 'https://evil.test/' }]; }],
]) test(`rejects details: ${name}`, () => { const d = detail(federal); change(d); assert.throws(() => verifyDetails(d, federal, location)); });
test('polygon validation rejects degenerate rings and respects holes/multipolygons', () => {
  assert(!validGeometry({ type: 'Polygon', coordinates: [[[0,0],[0,0],[0,0],[0,0]]] }));
  const withHole = structuredClone(polygon); withHole.coordinates.push([[-80.8,27.2],[-80.2,27.2],[-80.2,27.8],[-80.8,27.8],[-80.8,27.2]]);
  assert(!containsPoint(withHole, -80.5, 27.5)); assert(containsPoint(withHole, -80.9, 27.5));
  assert(containsPoint({ type: 'MultiPolygon', coordinates: [polygon.coordinates] }, location.lng, location.lat));
});
