import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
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
  assert.equal(structured.dateModified, page.updated);
  assert.equal(title, page.title);
  assert.equal(description, page.description);
  assert.equal((r.body.match(/<h1\b/g) || []).length, 1);
  assert(r.body.includes(`<meta name="robots" content="${page.noindex ? 'noindex' : 'index'}, follow">`));
  assert(r.body.includes(`<link rel="canonical" href="${site}${page.path}">`));
  assert.equal(page.path === '/' ? structured.name : structured.isPartOf.name, 'My Rep');
  assert(r.body.includes(`property="og:image" content="${site}/assets/social-card.png"`));
  assert(r.body.includes(`property="og:description" content="${page.description}"`));
  assert(/property="og:image:alt" content="[^"]+"/.test(r.body));
  for (const icon of ['/favicon.svg', '/favicon-32.png', '/apple-touch-icon.png']) assert(r.body.includes(`href="${icon}"`));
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
for (const [path, width, height] of [['/favicon.svg'], ['/favicon-32.png', 32, 32], ['/apple-touch-icon.png', 180, 180], ['/assets/social-card.png', 1200, 630], ['/assets/district-preview.png', 860, 344]]) {
  const expected = await readFile(new URL('../frontend/public' + path, import.meta.url));
  let bytes;
  if (base) {
    const r = await fetch(new URL(path, base), { redirect: 'manual' });
    assert.equal(r.status, 200, path);
    assert(r.headers.get('Content-Type')?.startsWith('image/'), path);
    bytes = Buffer.from(await r.arrayBuffer());
  } else bytes = await readFile(file(path.slice(1)));
  assert(bytes.equals(expected), 'Asset differs from source: ' + path);
  const metadata = await sharp(bytes).metadata();
  if (width) { assert.equal(metadata.width, width, path); assert.equal(metadata.height, height, path); }
  results.push({ path, width: metadata.width, height: metadata.height, sha256: createHash('sha256').update(bytes).digest('hex') });
}
assert(robots.includes('User-agent: OAI-SearchBot')); assert(robots.includes('User-agent: GPTBot')); assert(robots.includes('Disallow: /api/')); assert(robots.includes(`${site}/sitemap.xml`));
const indexable = pages.filter(p => !p.noindex);
assert.equal((sitemap.match(/<loc>/g) || []).length, indexable.length);
for (const page of indexable) assert(sitemap.includes(`<loc>${site}${page.path}</loc><lastmod>${page.updated}</lastmod>`));
assert((await resource('/llms.txt')).body.includes('Not a government'));
if (base) {
  for (const [from, to] of [['/about/', '/about'], ['/index.html', '/'], ['/privacy.html', '/privacy']]) {
    const response = await resource(from);
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('Location'), new URL(to, base).href);
  }
  const notFound = await resource('/not-a-real-page');
  assert.equal(notFound.headers.get('X-Robots-Tag'), 'noindex');
  assert(notFound.body.includes('That page is not on the map.'));
  for (const path of ['/not-a-real-page', '/.streamlit/secrets.toml', '/src/main.jsx']) assert.equal((await resource(path)).status, 404, path);
  const missing = await resource('/api/missing'); assert.equal(missing.status, 404); assert(missing.headers.get('Content-Type')?.includes('application/json'));
  const health = await resource('/api/health'); assert.equal(health.status, 200); assert.equal(JSON.parse(health.body).runtime, 'cloudflare-workers'); assert.equal(health.headers.get('Cache-Control'), 'no-store');
  const status = JSON.parse(health.body);
  assert.equal(status.provider_checks_performed, false);
  for (const key of ['openstates_key_present', 'congress_key_present']) assert.equal(typeof status.configuration[key], 'boolean');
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
assert.equal(release.site, site);
assert.equal(release.production, true);
assert.deepEqual(release.pages, indexable.map(p => p.path));
if (base && new URL(base).origin === site) assert.equal(release.dirty, false, 'Production must use a clean source commit');
const result = { verifiedAt: new Date().toISOString(), target: base || 'local production build', release, checks: results, passed: true };
await mkdir(new URL('../output/', import.meta.url), { recursive: true });
await writeFile(new URL(`../output/verification-${base ? new URL(base).hostname : 'build'}.json`, import.meta.url), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
