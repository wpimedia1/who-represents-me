import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

// One public street query, with at most one follow-up for the exact candidate.
const base = new URL(process.argv[2] || 'http://127.0.0.1:8787').origin;
const query = '100 N US Highway 1, Fort Pierce, FL 34950';
async function lookup(token) {
  const response = await fetch(new URL('/api/lookup', base), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, confirmation_token: token }), signal: AbortSignal.timeout(65000),
  });
  assert.equal(response.status, 200, 'Public address check failed');
  return response.json();
}
const manifest = await fetch(new URL('/build-info.json', base));
assert(manifest.ok);
const build = await manifest.json();
const initial = await lookup();
const point = initial.location;
const precise = ['house', 'building', 'amenity'].includes(point.feature_type) &&
  point.house_number === '100' && /^34950(?:-\d{4})?$/.test(point.postcode);
assert.equal(initial.requires_confirmation, !precise, 'Unexpected confirmation decision');
let result = initial;
if (!precise) {
  assert.deepEqual(initial.people, []);
  assert(initial.reasons.length && initial.confirmation_token);
  result = await lookup(initial.confirmation_token);
  assert.equal(result.confirmed_approximate, true);
  assert.equal(result.location.approximate, true);
  assert.equal(result.location.lat, point.lat);
  assert.equal(result.location.lng, point.lng);
}
assert(result.people.length > 0);
const evidence = { checkedAt: new Date().toISOString(), build, query, point, reasons: initial.reasons,
  confirmation: initial.requires_confirmation, before: initial.people.length, after: result.people.length,
  district: result.people.find(p => p.chamber === 'congress')?.district };
await mkdir('output', { recursive: true });
await writeFile('output/address-verification.json', JSON.stringify(evidence, null, 2) + '\n');
console.log(JSON.stringify(evidence));
