import assert from 'node:assert/strict';
import { containsPoint, validGeometry } from '../shared/geography.mjs';

export const CONTROL = Object.freeze({
  version: 'fort-pierce-119-2026-12-11', query: 'Fort Pierce City Hall, Fort Pierce, FL',
  lat: 27.4475837, lng: -80.3258117, tolerance: 0.001,
  bioguide: 'M001199', district: '21', geoid: '1221', vintage: '119th Congress',
  state: { chamber: 'senate', district: '29', geoid: '12029', vintage: '2024 state legislative districts' },
  validFrom: '2025-01-03T17:00:00Z', validUntil: '2027-01-03T17:00:00Z',
  sources: ['https://www.cityoffortpierce.com/1055/Contact-Us', 'https://www.congress.gov/member/brian-mast/M001199', 'https://mast.house.gov/our-district/', 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_ACS2025/MapServer/54'],
});
export function verifyLookup(result, now = Date.now()) {
  assert(now >= Date.parse(CONTROL.validFrom) && now < Date.parse(CONTROL.validUntil), 'Release control is outside its verified term; review authoritative controls');
  assert(!result.requires_confirmation, 'Named public control unexpectedly requires location confirmation; review its returned match');
  assert(result.location && Math.abs(result.location.lat - CONTROL.lat) <= CONTROL.tolerance && Math.abs(result.location.lng - CONTROL.lng) <= CONTROL.tolerance, 'Control location differs from the independently reviewed point');
  assert(Array.isArray(result.people), 'Missing representative list');
  const federal = result.people.find(p => p.chamber === 'congress' && p.federal);
  assert(federal, 'Required U.S. House provider path is missing');
  assert.equal(federal.bioguide, CONTROL.bioguide, 'Unexpected or missing authoritative Bioguide');
  assert.equal(String(federal.district).replace(/^FL-/, '').replace(/^0+/, ''), CONTROL.district, 'Unexpected U.S. House district');
  const state = result.people.find(p => p.chamber === CONTROL.state.chamber && !p.federal);
  assert(state && String(state.district).replace(/^FL-/, '') === CONTROL.state.district, 'Required Florida Senate district 29 is missing');
  assert(state.id && federal.id && state.id !== federal.id, 'Distinct profile IDs are required');
  return { state, federal };
}
export function verifyDetails(detail, person, location) {
  assert(!detail.bill_error, detail.bill_error); assert(!detail.boundary_error, detail.boundary_error);
  assert.equal(detail.person_id, person.id, 'Details belong to another representative');
  assert.equal(detail.bill_provider, person.federal ? 'Congress.gov' : 'OpenStates', 'Wrong bill provider provenance');
  assert.equal(detail.bills_fetched, true, 'Required bill provider was not successfully fetched');
  assert(Array.isArray(detail.bills), 'Bill response is not an array');
  for (const bill of detail.bills) {
    assert(bill.id && bill.identifier && bill.identifier !== 'Bill', 'Bill identifier missing');
    const url = new URL(bill.url); assert.equal(url.protocol, 'https:'); assert(!url.username && !url.password);
    assert(person.federal ? url.hostname === 'www.congress.gov' && /^\/bill\/\d+th-congress\//.test(url.pathname) : url.hostname === 'openstates.org', 'Unexpected bill source URL');
  }
  const collection = detail.boundary?.geometry;
  assert(collection?.type === 'FeatureCollection' && Array.isArray(collection.features) && collection.features.length > 0, 'Boundary must be a nonempty FeatureCollection');
  assert(collection.features.every(f => validGeometry(f.geometry)), 'Malformed district geometry');
  assert(collection.features.some(f => containsPoint(f.geometry, location.lng, location.lat)), 'Control point is outside the returned district');
  const district = String(person.district).replace(/^[A-Z]{2}-/, '').replace(/^0+/, '');
  assert(collection.features.every(f => String(f.properties?.BASENAME).replace(/^0+/, '') === district), 'Boundary district does not match the representative');
  const expected = person.federal ? CONTROL : CONTROL.state;
  assert.equal(detail.boundary.vintage, expected.vintage, 'Wrong map vintage');
  assert(collection.features.every(f => f.properties?.GEOID === expected.geoid), 'Wrong GEOID');
  return { chamber: person.chamber, person: person.id, district, geoid: collection.features[0].properties.GEOID,
    vintage: detail.boundary.vintage, provider: detail.bill_provider, bills: detail.bills.length, boundary: true,
    dateKinds: detail.bills.map(b => b.date_kind), billIds: detail.bills.map(b => b.identifier) };
}
export async function runProviderChecks(base, fetcher = fetch, now = Date.now()) {
  const request = async (path, body) => {
    const response = await fetcher(new URL(path, base), body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(65000) } : {});
    const data = await response.json(); assert(response.ok, data.error || `HTTP ${response.status}`); return data;
  };
  const health = await request('/api/health');
  assert.equal(health.provider_checks_performed, false, 'Health must not imply provider verification');
  assert(health.configuration?.openstates_key_present && health.configuration?.congress_key_present, 'Required provider keys are not both configured');
  const result = await request('/api/lookup', { query: CONTROL.query });
  const { state, federal } = verifyLookup(result, now), checks = [];
  for (const person of [state, federal]) {
    const detail = await request('/api/details', { id: person.id, lat: result.location.lat, lng: result.location.lng });
    checks.push(verifyDetails(detail, person, result.location));
  }
  return { passed: true, control: CONTROL.version, target: new URL(base).origin, representatives: result.people.length,
    observed: { lat: result.location.lat, lng: result.location.lng, feature: result.location.feature_type, postcode: result.location.postcode, bioguide: federal.bioguide },
    federalCoverage: true, checks };
}
