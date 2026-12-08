import { describe, it, expect, afterEach } from 'vitest';
import { SELF, env, runInDurableObject, evictDurableObject, reset } from 'cloudflare:test';
import { readBody } from './index';
afterEach(async () => { await reset(); });
describe('production routes', () => {
  it.each(['/', '/about', '/how-it-works', '/data-sources', '/privacy', '/demo', '/404.html'])('uses My Rep consistently at %s', async path => {
    const response = await SELF.fetch(`https://my-rep.app${path}`);
    const html = await response.text();
    expect(html).not.toMatch(/Who Represents Me/i);
    expect(html).toMatch(/<title>[^<]+ \| My Rep<\/title>/);
    expect(html).toContain('property="og:site_name" content="My Rep"');
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1]);
    expect(schema['@type'] === 'WebSite' ? schema.name : schema.isPartOf.name).toBe('My Rep');
    expect(new URL(schema.url).origin).toBe('https://my-rep.app');
  });
  it('prevents HTML transformations without relaxing CSP or API privacy', async () => {
    const page = await SELF.fetch('https://my-rep.app/');
    expect(page.headers.get('Cache-Control')).toBe('public, no-cache, no-transform');
    expect(page.headers.get('Content-Security-Policy')).not.toContain('cloudflareinsights.com');
    await page.arrayBuffer();
    const api = await SELF.fetch('https://my-rep.app/api/health');
    expect(api.headers.get('Cache-Control')).toBe('no-store');
    await api.arrayBuffer();
  });
  it('serves prerendered content and built JS, not JSX source', async () => { const r = await SELF.fetch('https://my-rep.app/'); const html = await r.text(); expect(r.status).toBe(200); expect(html).toContain('data-prerendered="/"'); expect(html).toContain('Find your'); expect(html).not.toContain('/src/main.jsx'); expect(html).toContain('/assets/index-'); expect(r.headers.get('Content-Security-Policy')).toContain("script-src 'self' 'sha256-"); expect(r.headers.get('X-Robots-Tag')).toBeNull(); });
  it.each(['/about', '/how-it-works', '/data-sources', '/privacy'])('serves %s', async path => { const r = await SELF.fetch(`https://my-rep.app${path}`); expect(r.status).toBe(200); expect(await r.text()).toContain(`rel="canonical" href="https://my-rep.app${path}"`); });
  it.each(['/does-not-exist', '/src/main.jsx', '/.streamlit/secrets.toml', '/server.py'])('returns a true 404 at %s', async path => { const r = await SELF.fetch(`https://my-rep.app${path}`); expect(r.status).toBe(404); expect(await r.text()).toContain('That page is not on the map'); });
  it('returns JSON for unknown APIs even with HTML accept', async () => { const r = await SELF.fetch('https://my-rep.app/api/missing', { headers: { Accept: 'text/html' } }); expect(r.status).toBe(404); expect(r.headers.get('Content-Type')).toContain('application/json'); });
  it('serves noindex demo and redirects old query URL', async () => { const r = await SELF.fetch('https://my-rep.app/demo'); expect(r.headers.get('X-Robots-Tag')).toBe('noindex'); const old = await SELF.fetch('https://my-rep.app/?demo=1', { redirect: 'manual' }); expect(old.status).toBe(301); expect(old.headers.get('Location')).toBe('https://my-rep.app/demo'); });
  it('noindexes noncanonical workers.dev previews', async () => { const r = await SELF.fetch('https://my-rep.wpimedia.workers.dev/'); expect(r.headers.get('X-Robots-Tag')).toBe('noindex'); });
  it('health is no-store and reports native runtime', async () => { const r = await SELF.fetch('https://my-rep.app/api/health'); expect((await r.json() as any).runtime).toBe('cloudflare-workers'); expect(r.headers.get('Cache-Control')).toBe('no-store'); });
  it('blocks cross-origin API use', async () => { const r = await SELF.fetch('https://my-rep.app/api/lookup', { method: 'POST', headers: { Origin: 'https://evil.test', 'Content-Type': 'application/json' }, body: '{"query":"Detroit"}' }); expect(r.status).toBe(403); expect(r.headers.get('Access-Control-Allow-Origin')).toBeNull(); });
  it('rejects unsupported method', async () => { const r = await SELF.fetch('https://my-rep.app/api/lookup'); expect(r.status).toBe(405); });
  it('rejects oversized streamed body without content-length', async () => { const r = new Request('https://local/api/lookup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('x'.repeat(4097))); c.close(); } }) }); await expect(readBody(r)).rejects.toMatchObject({ status: 413 }); });
  it.each(['null', '[]', 'invalid'])('rejects invalid JSON shape %s', async body => { const r = await SELF.fetch('https://my-rep.app/api/lookup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }); expect(r.status).toBe(400); });
  it('rejects non-JSON requests', async () => { const r = await SELF.fetch('https://my-rep.app/api/lookup', { method: 'POST', body: 'query=x' }); expect(r.status).toBe(415); });
  it('shares the rate cap and retains it through eviction', async () => {
    const stub = (env as any).CIVIC.getByName('production-coordinator');
    const request = () => SELF.fetch('https://my-rep.app/api/lookup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"query":""}' });
    for (let i = 0; i < 40; i++) { const r = await request(); await r.arrayBuffer(); expect(r.status).toBe(400); }
    const blocked = await request(); await blocked.arrayBuffer(); expect(blocked.status).toBe(429);
    await evictDurableObject(stub);
    const after = await request(); await after.arrayBuffer(); expect(after.status).toBe(429);
    const keys = await runInDurableObject(stub, async (_, state) => [...(await state.storage.list()).keys()]);
    expect(keys).toEqual(['events']);
  });
  it('geocoder pacing persists across eviction and rejects simultaneous reservation', async () => {
    const stub = (env as any).CIVIC.getByName('geo-test');
    await runInDurableObject(stub, async (instance: any) => { const release = await instance.reserveGeocode(); await expect(instance.reserveGeocode()).rejects.toMatchObject({ status: 429 }); release(); });
    await evictDurableObject(stub);
    await runInDurableObject(stub, async (instance: any, state) => { expect(await state.storage.get('nextGeocodeAt')).toBeGreaterThan(Date.now()); await expect(instance.reserveGeocode()).rejects.toMatchObject({ status: 429 }); });
  });
});
