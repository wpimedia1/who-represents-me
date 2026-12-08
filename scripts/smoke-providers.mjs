import assert from 'node:assert/strict';
const base = process.argv[2] || 'http://127.0.0.1:8787';
const health = await (await fetch(new URL('/api/health', base))).json();
if (!health.lookup_configured) throw new Error('Set OPEN_API_KEY as a Worker Secret (or in ignored .dev.vars locally), then rerun this check.');
async function post(path, body) {
  const r = await fetch(new URL(path, base), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(65000) });
  const data = await r.json(); assert(r.ok, data.error || `HTTP ${r.status}`); return data;
}
const result = await post('/api/lookup', { query: 'Detroit, MI' });
assert(result.people.length, 'No representatives returned');
const chambers = new Set();
for (const person of result.people) {
  if (chambers.has(person.chamber)) continue;
  chambers.add(person.chamber);
  const detail = await post('/api/details', { id: person.id, lat: result.location.lat, lng: result.location.lng });
  assert(!detail.bill_error, detail.bill_error); assert(!detail.boundary_error, detail.boundary_error);
  assert(detail.boundary?.geometry, detail.boundary?.message || 'No verified boundary');
  console.log(JSON.stringify({ chamber: person.chamber, bills: detail.bills.length, boundary: true }));
}
console.log(JSON.stringify({ passed: true, target: new URL(base).origin, representatives: result.people.length, chambers: [...chambers], federalCoverage: result.people.some(p => p.federal) }));
