import { DurableObject } from 'cloudflare:workers';
import { CivicService, ServiceError, object, type Keys } from './service';
import security from './generated/security.json';

export type Env = Cloudflare.Env & Keys & { LOCAL_DEV?: string };
export function healthStatus(env: Keys) {
  return { status: 'ok', runtime: 'cloudflare-workers', provider_checks_performed: false, configuration: { openstates_key_present: Boolean(env.OPEN_API_KEY), congress_key_present: Boolean(env.CONGRESS_API_KEY) } };
}
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) throw new ServiceError('A JSON request is required.', 415);
  if (Number(request.headers.get('content-length')) > 4096) throw new ServiceError('Request body exceeds 4096 bytes.', 413);
  const reader = request.body?.getReader();
  if (!reader) throw new ServiceError('A JSON object is required.', 400);
  let size = 0, raw = ''; const decoder = new TextDecoder();
  while (true) { const part = await reader.read(); if (part.done) break; size += part.value.byteLength; if (size > 4096) { await reader.cancel(); throw new ServiceError('Request body exceeds 4096 bytes.', 413); } raw += decoder.decode(part.value, { stream: true }); }
  try { const data = JSON.parse(raw + decoder.decode()); if (!object(data)) throw new Error(); return data; } catch { throw new ServiceError('A valid JSON object is required.', 400); }
}
function failure(error: unknown): Response {
  const known = error instanceof ServiceError;
  return Response.json({ error: known ? error.message : 'The service could not complete this request. Please try again.' }, { status: known ? error.status : 500, headers: known && error.retryAfter ? { 'Retry-After': String(error.retryAfter) } : {} });
}
export class CivicCoordinator extends DurableObject<Env> {
  private service: CivicService;
  private events: number[] = [];
  private nextGeocodeAt = 0;
  private geocodeBusy = false;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => { this.events = await ctx.storage.get<number[]>('events') || []; this.nextGeocodeAt = await ctx.storage.get<number>('nextGeocodeAt') || 0; });
    this.service = new CivicService(env, () => this.reserveGeocode());
  }
  private async reserveGeocode() {
    let blocked = false;
    await this.ctx.blockConcurrencyWhile(async () => {
      const now = Date.now();
      if (this.geocodeBusy || now < this.nextGeocodeAt) { blocked = true; return; }
      this.geocodeBusy = true; this.nextGeocodeAt = now + 1050;
      await this.ctx.storage.put('nextGeocodeAt', this.nextGeocodeAt);
    });
    if (blocked) throw new ServiceError('Location search is busy. Please try again in a moment.', 429, 2);
    return () => { this.geocodeBusy = false; };
  }
  async fetch(request: Request) {
    try {
      const path = new URL(request.url).pathname;
      if (!['/api/lookup', '/api/details'].includes(path)) throw new ServiceError('API route not found.', 404);
      const data = await readBody(request);
      let limited = false;
      await this.ctx.blockConcurrencyWhile(async () => {
        const now = Date.now(); this.events = this.events.filter(t => t > now - 60000);
        if (this.events.length >= 40) { limited = true; return; }
        this.events.push(now); await this.ctx.storage.put('events', this.events);
      });
      if (limited) throw new ServiceError('The service is busy. Please try again in a minute.', 429, 60);
      return Response.json(path === '/api/lookup' ? await this.service.lookup(data) : await this.service.details(data));
    } catch (error) { return failure(error); }
  }
}

const pages = new Set(['/', '/about', '/how-it-works', '/data-sources', '/privacy', '/demo']);
export function canonicalRedirect(request: Request, env: Env): Response | null {
  const url = new URL(request.url), site = new URL(env.SITE_URL);
  // Wrangler can forward the configured custom hostname through its local proxy.
  const local = env.LOCAL_DEV === 'true';
  if (!local && ![site.hostname, `www.${site.hostname}`].includes(url.hostname)) throw new ServiceError('This hostname is not supported.', 421);
  const target = new URL(local ? url.origin : site.origin);
  // Assign the path explicitly: a //path must never become a redirect authority.
  target.pathname = url.pathname; target.search = url.search;
  const legacyDemo = url.pathname === '/' && url.searchParams.get('demo') === '1';
  if (legacyDemo) { target.pathname = '/demo'; target.searchParams.delete('demo'); }
  else if (url.pathname === '/index.html') target.pathname = '/';
  else if (url.pathname.endsWith('.html') && pages.has(url.pathname.slice(0, -5))) target.pathname = url.pathname.slice(0, -5);
  else if (url.pathname.endsWith('/') && pages.has(url.pathname.slice(0, -1))) target.pathname = url.pathname.slice(0, -1);
  if (target.href === url.href) return null;
  if (!['GET', 'HEAD'].includes(request.method)) throw new ServiceError('Send API requests directly to the canonical HTTPS address.', 400);
  return Response.redirect(target.href, legacyDemo ? 301 : 308);
}
export function secure(response: Response, request: Request, env: Env): Response {
  const headers = new Headers(response.headers), url = new URL(request.url);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Content-Security-Policy', `default-src 'self'; script-src 'self' ${security.hashes.join(' ')}; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'`);
  if (url.protocol === 'https:') headers.set('Strict-Transport-Security', 'max-age=31536000');
  if (url.pathname.startsWith('/api/')) { headers.set('Cache-Control', 'no-store'); headers.set('X-Robots-Tag', 'noindex, nofollow'); }
  else if (url.origin !== env.SITE_URL || url.pathname === '/demo' || response.status >= 400) headers.set('X-Robots-Tag', 'noindex');
  // Preserve the audited HTML: Cloudflare must not inject an analytics beacon.
  if (headers.get('Content-Type')?.includes('text/html')) headers.set('Cache-Control', 'public, no-cache, no-transform');
  return new Response(request.method === 'HEAD' ? null : response.body, { status: response.status, statusText: response.statusText, headers });
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const started = performance.now();
    let response: Response;
    try {
      const url = new URL(request.url);
      const redirect = canonicalRedirect(request, env);
      if (redirect) response = redirect;
      else if (url.pathname.startsWith('/api/')) {
        if (url.pathname === '/api/health' && ['GET', 'HEAD'].includes(request.method)) response = Response.json(healthStatus(env));
        else if (!['/api/lookup', '/api/details'].includes(url.pathname)) throw new ServiceError('API route not found.', 404);
        else if (request.method !== 'POST') throw new ServiceError('Use POST for this API route.', 405);
        else {
          const origin = request.headers.get('origin');
          if ((origin && origin !== url.origin) || request.headers.get('sec-fetch-site') === 'cross-site') throw new ServiceError('Cross-origin API requests are not allowed.', 403);
          const data = await readBody(request);
          response = await env.CIVIC.getByName('production-coordinator').fetch(new Request(`https://internal${url.pathname}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }));
        }
      } else if (!['GET', 'HEAD'].includes(request.method)) throw new ServiceError('Method not allowed.', 405);
      else {
        const asset = new URL(url); asset.search = '';
        if (pages.has(url.pathname)) asset.pathname = url.pathname === '/' ? '/index.html' : `${url.pathname}.html`;
        response = await env.ASSETS.fetch(new Request(asset, { method: request.method }));
        if (response.status === 404) {
          asset.pathname = '/404.html'; const page = await env.ASSETS.fetch(new Request(asset));
          response = new Response(page.body, { status: 404, headers: page.headers });
        } else if (url.pathname === '/404.html') response = new Response(response.body, { status: 404, headers: response.headers });
      }
    } catch (error) { response = failure(error); }
    const route = new URL(request.url).pathname;
    if (route.startsWith('/api/')) console.info(JSON.stringify({ route: ['/api/lookup', '/api/details', '/api/health'].includes(route) ? route : '/api/unknown', status: response.status, duration_ms: Math.round(performance.now() - started) }));
    return secure(response, request, env);
  },
} satisfies ExportedHandler<Env>;
