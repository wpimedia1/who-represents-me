import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pages } from '../frontend/src/pages.mjs';
const base = process.argv[2];
const config = JSON.parse(await readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
const site = config.vars.SITE_URL;
const file = p => new URL(`../frontend/dist/client/${p}`, import.meta.url);
const results = [];
async function resource(path) {
  if (base) { const r = await fetch(new URL(path, base), { redirect: 'manual' }); return { status: r.status, headers: r.headers, body: await r.text() }; }
  return { status: 200, headers: new Headers(), body: await readFile(file(path === '/' ? 'index.html' : path.replace(/^\//, '') + (pages.some(p => p.path === path) ? '.html' : '')), 'utf8') };
}
const titles = new Set(), descriptions = new Set();
for (const page of pages.filter(p => p.path !== '/404')) {
  const r = await resource(page.path); assert.equal(r.status, 200, page.path);
  const title = r.body.match(/<title>(.*?)<\/title>/)?.[1], description = r.body.match(/<meta name="description" content="([^"]+)"/)?.[1];
  assert(title && !titles.has(title)); titles.add(title); assert(description && !descriptions.has(description)); descriptions.add(description);
  assert(title.endsWith(' | My Rep'), 'Incorrect product name in title');
  assert(!/Who Represents Me/i.test(r.body), 'Obsolete public branding');
  assert(r.body.includes('property="og:site_name" content="My Rep"'));
  assert(r.body.includes(`property="og:title" content="${title}"`));
  assert(r.body.includes(`href="${site}${page.path}"`));
  assert(r.body.includes(`data-prerendered="${page.path}"`)); assert(!r.body.includes('/src/main.jsx'));
  for (const tag of r.body.matchAll(/<img\b[^>]*>/g)) assert(/\balt=/.test(tag[0]), 'image missing alt');
  const schema = r.body.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)?.[1]; assert(schema); assert.equal(JSON.parse(schema).url, `${site}${page.path}`);
  const structured = JSON.parse(schema);
  assert.equal(page.path === '/' ? structured.name : structured.isPartOf.name, 'My Rep');
  assert(r.body.includes('property="og:image"')); assert(r.body.includes('/favicon.svg'));
  if (base) {
    assert(r.headers.get('Cache-Control')?.includes('no-transform'));
    assert(!r.body.includes('static.cloudflareinsights.com'), 'Unexpected analytics injection');
    assert.equal(r.headers.get('X-Content-Type-Options'), 'nosniff');
    assert(r.headers.get('Content-Security-Policy')?.includes(`'sha256-${createHash('sha256').update(schema).digest('base64')}'`));
    const js = [...r.body.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => m[1]);
    for (const path of js) { const asset = await fetch(new URL(path, base)); assert.equal(asset.status, 200); assert(/javascript/.test(asset.headers.get('Content-Type') || '')); await asset.arrayBuffer(); }
  }
  results.push({ path: page.path, status: r.status, title, prerendered: true, schema: true });
}
const robots = (await resource('/robots.txt')).body, sitemap = (await resource('/sitemap.xml')).body;
assert(robots.includes('User-agent: OAI-SearchBot')); assert(robots.includes('User-agent: GPTBot')); assert(robots.includes('Disallow: /api/')); assert(robots.includes(`${site}/sitemap.xml`));
assert.equal((sitemap.match(/<loc>/g) || []).length, 5); assert(!sitemap.includes('/demo')); assert(!sitemap.includes('/api/'));
assert((await resource('/llms.txt')).body.includes('Not a government'));
if (base) {
  for (const path of ['/not-a-real-page', '/.streamlit/secrets.toml', '/src/main.jsx']) assert.equal((await resource(path)).status, 404, path);
  const missing = await resource('/api/missing'); assert.equal(missing.status, 404); assert(missing.headers.get('Content-Type')?.includes('application/json'));
  const health = await resource('/api/health'); assert.equal(health.status, 200); assert.equal(JSON.parse(health.body).runtime, 'cloudflare-workers'); assert.equal(health.headers.get('Cache-Control'), 'no-store');
  if (new URL(base).origin === site) {
    const canonicalHost = new URL(site).hostname;
    const aliases = [`http://${canonicalHost}`];
    if (config.routes?.some(route => route.pattern === `www.${canonicalHost}`)) aliases.push(`http://www.${canonicalHost}`, `https://www.${canonicalHost}`);
    for (const origin of aliases) {
      const r = await fetch(`${origin}/about.html?source=release-check`, { redirect: 'manual' });
      assert.equal(r.status, 308, origin);
      assert.equal(r.headers.get('Location'), `${site}/about?source=release-check`, origin);
      await r.body?.cancel();
      results.push({ origin, redirect: `${site}/about?source=release-check`, status: 308 });
    }
  }
}
const release = JSON.parse((await resource('/build-info.json')).body);
const result = { verifiedAt: new Date().toISOString(), target: base || 'local production build', release, checks: results, passed: true };
await mkdir(new URL('../output/', import.meta.url), { recursive: true });
await writeFile(new URL(`../output/verification-${base ? new URL(base).hostname : 'build'}.json`, import.meta.url), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
