import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { CONTROL, runProviderChecks } from './provider-verification.mjs';
const base = new URL(process.argv[2] || 'http://127.0.0.1:8787').origin;
const evidence = { checkedAt: new Date().toISOString(), target: base, expected: CONTROL, passed: false, requests: [] };
await mkdir('output', { recursive: true });
try {
  const manifest = await fetch(new URL('/build-info.json', base));
  assert(manifest.ok, 'Build manifest unavailable');
  evidence.build = await manifest.json();
  const result = await runProviderChecks(base, async (url, options) => {
    const response = await fetch(url, options);
    evidence.requests.push({ path: url.pathname, person: options.body && JSON.parse(options.body).id, status: response.status });
    return response;
  });
  Object.assign(evidence, result);
  console.log(JSON.stringify(result));
} finally {
  await writeFile('output/provider-verification.json', JSON.stringify(evidence, null, 2) + '\n');
}
