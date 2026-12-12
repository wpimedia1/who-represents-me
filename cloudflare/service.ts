import { assessLocation, type ResolvedLocation } from './location';
import maps from '../shared/map-sources.json';
import { validGeometry } from '../shared/geography.mjs';
export { validGeometry } from '../shared/geography.mjs';
export interface Keys { OPEN_API_KEY?: string; CONGRESS_API_KEY?: string; GEOCODER_URL?: string; SITE_URL?: string }
type RecordData = Record<string, any>;
export class ServiceError extends Error {
  constructor(message: string, public status = 502, public retryAfter?: number) { super(message); }
}
export const object = (value: unknown): value is RecordData => value !== null && typeof value === 'object' && !Array.isArray(value);
export const text = (value: unknown): string => typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
export function normalizeLocation(value: unknown): string {
  if (typeof value !== 'string') throw new ServiceError('Enter an address, city and state, or ZIP code (2-200 characters).', 400);
  const query = value.normalize('NFKC').replace(/\s+/gu, ' ').replace(/\s*,(?:\s*,)*\s*/gu, ', ').replace(/^[,\s]+|[,\s]+$/gu, '');
  if (query.length < 2 || query.length > 200) throw new ServiceError('Enter an address, city and state, or ZIP code (2-200 characters).', 400);
  return query;
}
export function safeUrl(value: unknown): string | null {
  try {
    const url = new URL(text(value));
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
export function coordinates(lat: unknown, lng: unknown): [number, number] {
  if (![lat, lng].every(v => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v)))) throw new ServiceError('Valid latitude and longitude are required.', 400);
  const pair: [number, number] = [Number(lat), Number(lng)];
  if (Math.abs(pair[0]) > 90 || Math.abs(pair[1]) > 180) throw new ServiceError('Valid latitude and longitude are required.', 400);
  return pair;
}
export interface Person {
  id: string; name: string; role: string; chamber: string; district: string;
  jurisdiction: string; jurisdiction_id: string; party: string; image: string | null;
  website: string | null; offices: { name: string; address: string; phone: string; email: string }[];
  bioguide: string | null; federal: boolean;
}
const items = (value: unknown): RecordData[] => Array.isArray(value) ? value.filter(object) : [];
export function normalizePerson(p: RecordData): Person {
  const role = object(p.current_role) ? p.current_role : {};
  const jurisdiction = object(p.jurisdiction) ? p.jurisdiction : {};
  const federal = jurisdiction.id === 'ocd-jurisdiction/country:us/government';
  const chamber = role.org_classification === 'upper' ? (federal ? 'federal-senate' : 'senate') : role.org_classification === 'lower' ? (federal ? 'congress' : 'house') : 'unknown';
  const offices = items(p.offices).map(o => ({ name: text(o.name) || 'Office', address: text(o.address), phone: text(o.voice), email: text(o.email) }));
  if (text(p.email)) {
    if (!offices.length) offices.push({ name: 'Office', address: '', phone: '', email: text(p.email) });
    else if (!offices[0].email) offices[0].email = text(p.email);
  }
  const bioguide = items(p.other_identifiers).find(i => i.scheme === 'bioguide' && /^[A-Za-z]\d{6}$/.test(text(i.identifier)));
  return {
    id: text(p.id), name: text(p.name) || 'Name unavailable', role: text(role.title) || 'Representative',
    chamber, district: text(role.district), jurisdiction: text(jurisdiction.name), jurisdiction_id: text(jurisdiction.id),
    party: text(p.party) || 'Not listed', image: safeUrl(p.image), website: items(p.links).map(i => safeUrl(i.url)).find(Boolean) || null,
    offices, bioguide: bioguide ? text(bioguide.identifier) : null, federal,
  };
}
const OS = 'https://v3.openstates.org';
const canonical = (value: unknown) => text(value).trim().toLowerCase().replace(/^[a-z]{2}-/, '').replace(/^0+(?=\d)/, '');
export function billDate(action: unknown, updated?: unknown) {
  const valid = (value: unknown) => {
    const day = text(value).match(/^\d{4}-\d{2}-\d{2}(?=$|T)/)?.[0];
    if (!day || !Number.isFinite(Date.parse(text(value)))) return null;
    const parsed = new Date(day); return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day ? day : null;
  };
  const actionDate = valid(action), updateDate = valid(updated);
  return { date: actionDate || updateDate, date_kind: actionDate ? 'last_action' : updateDate ? 'record_updated' : 'unavailable' };
}
export class CivicService {
  private confirmations = new Map<string, { query: string; location: ResolvedLocation; expires: number }>();
  private cache = new Map<string, { expires: number; value: any; bytes: number }>();
  private cacheBytes = 0;
  private removeCached(id: string) {
    const entry = this.cache.get(id);
    if (entry) { this.cacheBytes -= entry.bytes; this.cache.delete(id); }
  }
  // Native Worker fetch requires its global receiver, unlike injected test functions.
  constructor(private keys: Keys, private reserveGeocode: () => Promise<() => void>, private fetcher: typeof fetch = globalThis.fetch.bind(globalThis), private now: () => number = Date.now) {}
  async cached<T>(key: unknown[], ttl: number, loader: () => Promise<T>): Promise<T> {
    const id = JSON.stringify(key), entry = this.cache.get(id), now = this.now();
    for (const [k, v] of this.cache) if (v.expires <= now) this.removeCached(k);
    if (entry && entry.expires > now) { this.cache.delete(id); this.cache.set(id, entry); return entry.value; }
    const value = await loader();
    const bytes = new TextEncoder().encode(id + JSON.stringify(value)).byteLength;
    this.removeCached(id);
    if (bytes <= 8 * 1024 * 1024) {
      this.cache.set(id, { expires: this.now() + ttl * 1000, value, bytes });
      this.cacheBytes += bytes;
      while (this.cache.size > 256 || this.cacheBytes > 8 * 1024 * 1024) this.removeCached(this.cache.keys().next().value!);
    }
    return value;
  }
  async get(service: string, base: string, params: Record<string, string | number | string[]> = {}, headers: Record<string, string> = {}) {
    const url = new URL(base);
    for (const [key, value] of Object.entries(params)) for (const item of Array.isArray(value) ? value : [value]) url.searchParams.append(key, String(item));
    try {
      const response = await this.fetcher(url.href, { headers, redirect: 'manual', signal: AbortSignal.timeout(20000) });
      if (response.status !== 200) await response.body?.cancel();
      if (response.status === 429) throw new ServiceError(`${service} is rate limited. Please try again shortly.`, 429, 60);
      if ([401, 403].includes(response.status)) throw new ServiceError(`${service} access is unavailable. The site operator must check its API configuration.`, 503);
      if (response.status !== 200) throw new ServiceError(`${service} could not complete the request. Please try again.`);
      const limit = 4 * 1024 * 1024;
      const tooLarge = () => new ServiceError(`${service} returned too much data. Try a more precise location or contact the site operator.`);
      if (Number(response.headers.get('Content-Length')) > limit) { await response.body?.cancel(); throw tooLarge(); }
      const reader = response.body?.getReader();
      if (!reader) throw new ServiceError(`${service} returned an empty response.`);
      let size = 0, raw = ''; const decoder = new TextDecoder();
      while (true) {
        const part = await reader.read(); if (part.done) break;
        size += part.value.byteLength;
        if (size > limit) { await reader.cancel(); throw tooLarge(); }
        raw += decoder.decode(part.value, { stream: true });
      }
      return JSON.parse(raw + decoder.decode());
    } catch (error) {
      if (error instanceof ServiceError) throw error;
      // Never report URL-bearing fetch errors: Congress query strings contain a key.
      if (error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name)) throw new ServiceError(`${service} timed out. Please try again.`);
      if (error instanceof SyntaxError) throw new ServiceError(`${service} returned an invalid response. Please try again later.`);
      throw new ServiceError(`${service} could not be reached. Please try again.`);
    }
  }
  async geocode(query: string) {
    return this.cached(['geo', query.toLowerCase()], 3600, async () => {
      const release = await this.reserveGeocode();
      try {
        const endpoint = safeUrl(this.keys.GEOCODER_URL || 'https://nominatim.openstreetmap.org/search');
        if (!endpoint) throw new ServiceError('Location search is not configured correctly.', 503);
        const data = await this.get('Location search', endpoint, { q: query, format: 'json', limit: 1, countrycodes: 'us', addressdetails: 1 }, { 'User-Agent': `MyRep/1.0 (+${this.keys.SITE_URL || 'https://my-rep.app'}/about)` });
        if (!Array.isArray(data)) throw new ServiceError('Location search returned an invalid response.');
        if (!data.length) throw new ServiceError('No U.S. location found. Try the city and state or a 5-digit ZIP code; exact street formatting is not required.', 404);
        if (!object(data[0])) throw new ServiceError('Location search returned an invalid response.');
        const [lat, lng] = coordinates(data[0].lat, data[0].lon);
        const address = object(data[0].address) ? data[0].address : {};
        const feature_type = text(data[0].addresstype).slice(0, 64), house_number = text(address.house_number).slice(0, 32), postcode = text(address.postcode).slice(0, 32);
        const name = text(data[0].display_name).trim().slice(0, 1000);
        if (!name) throw new ServiceError('Location search returned an unnamed point. Try a city and state or a ZIP code.');
        return { name, lat, lng, feature_type, house_number, postcode, approximate: !['house', 'building', 'amenity'].includes(feature_type) || !house_number };
      } finally { release(); }
    });
  }
  async people(lat: number, lng: number): Promise<Person[]> {
    if (!this.keys.OPEN_API_KEY) throw new ServiceError('Representative lookup is not configured. The site operator must add the OpenStates API key.', 503);
    return this.cached(['people', lat, lng], 600, async () => {
      const data = await this.get('OpenStates', `${OS}/people.geo`, { lat, lng, include: ['offices', 'other_identifiers', 'links'] }, { 'X-Api-Key': this.keys.OPEN_API_KEY! });
      if (!object(data) || !Array.isArray(data.results)) throw new ServiceError('OpenStates returned an invalid representative list.');
      const order: Record<string, number> = { senate: 0, house: 1, congress: 2, 'federal-senate': 3 };
      return items(data.results).filter(p => text(p.id)).map(normalizePerson).sort((a, b) => (order[a.chamber] ?? 4) - (order[b.chamber] ?? 4));
    });
  }
  async boundary(person: Person, lat: number, lng: number) {
    const state = person.chamber === 'federal-senate';
    const config = maps[person.chamber as 'congress' | 'senate' | 'house' | 'federal-senate'];
    if (!config) return { geometry: null, message: 'A matching district boundary is not available for this office.' };
    if (person.chamber === 'congress' && (this.now() < Date.parse(maps.congress.validFrom) || this.now() >= Date.parse(maps.congress.validUntil))) return { geometry: null, message: 'Congressional map verification is required for this term. No outdated boundary is shown.' };
    const metadata = await this.cached(['map-metadata', maps.revision, config.url], 300, () => this.get('Census map metadata', config.url, { f: 'json' }));
    if (!object(metadata) || metadata.name !== config.name || metadata.geometryType !== 'esriGeometryPolygon') throw new ServiceError('Census map metadata changed. No unverified boundary is shown.');
    return this.cached(['boundary', maps.revision, config.url, config.vintage, person.chamber, person.district, lat, lng], 86400, async () => {
      const source = config.url;
      const data = await this.get('Census district map', `${source}/query`, { f: 'geojson', geometry: `${lng},${lat}`, geometryType: 'esriGeometryPoint', inSR: 4326, spatialRel: 'esriSpatialRelIntersects', outFields: state ? 'NAME,GEOID' : person.chamber === 'congress' ? 'NAME,BASENAME,GEOID,CDSESSN' : 'NAME,BASENAME,GEOID', outSR: 4326, returnGeometry: 'true', maxAllowableOffset: state ? 0.001 : 0.0001 });
      if (!object(data) || data.error || !Array.isArray(data.features)) throw new ServiceError('Census returned an invalid district boundary.');
      const features = items(data.features).filter(f => validGeometry(f.geometry) && (state || (canonical(person.district) && canonical(f.properties?.BASENAME) === canonical(person.district))) && (person.chamber !== 'congress' || text(f.properties?.CDSESSN) === maps.congress.session));
      if (!features.length) return { geometry: null, message: 'Census and representative district records do not match or lack valid geometry. No boundary is shown.' };
      return { geometry: { type: 'FeatureCollection', features }, vintage: config.vintage, source, configuration: maps.revision, message: null };
    });
  }
  async bills(person: Person) {
    return this.cached(['bills', person.id], 600, async () => {
      if (person.federal) {
        if (!this.keys.CONGRESS_API_KEY) throw new ServiceError('Congress.gov bill lookup is not configured.', 503);
        if (!person.bioguide) throw new ServiceError('No authoritative Bioguide ID is available for this representative.', 404);
        // Provider-compatible query authentication. Never log this request URL.
        const data = await this.get('Congress.gov', `https://api.congress.gov/v3/member/${person.bioguide}/sponsored-legislation`, { api_key: this.keys.CONGRESS_API_KEY, format: 'json', limit: 5 });
        if (!object(data) || !Array.isArray(data.sponsoredLegislation) || !data.sponsoredLegislation.every(object)) throw new ServiceError('Congress.gov returned an invalid bill list.');
        const routes: Record<string, string> = { hr: 'house-bill', s: 'senate-bill', hjres: 'house-joint-resolution', sjres: 'senate-joint-resolution', hres: 'house-resolution', sres: 'senate-resolution', hconres: 'house-concurrent-resolution', sconres: 'senate-concurrent-resolution' };
        return data.sponsoredLegislation.slice(0, 5).map((b: RecordData) => {
          const kind = text(b.type).toLowerCase(), congress = text(b.congress), number = text(b.number), action = object(b.latestAction) ? b.latestAction : {};
          return { id: `${congress}-${kind}-${number}`, identifier: `${kind.toUpperCase()} ${number}`, title: text(b.title) || text(b.latestTitle) || 'Title unavailable', ...billDate(action.actionDate), status: text(action.text) || 'Status not listed', url: routes[kind] && /^\d+$/.test(congress) && /^\d+$/.test(number) ? `https://www.congress.gov/bill/${congress}th-congress/${routes[kind]}/${number}` : null };
        });
      }
      const data = await this.get('OpenStates bills', `${OS}/bills`, { sponsor: person.id, jurisdiction: person.jurisdiction_id, sort: 'updated_desc', per_page: 5 }, { 'X-Api-Key': this.keys.OPEN_API_KEY || '' });
      if (!object(data) || !Array.isArray(data.results) || !data.results.every(object)) throw new ServiceError('OpenStates returned an invalid bill list.');
      return data.results.slice(0, 5).map((b: RecordData) => ({ id: text(b.id), identifier: text(b.identifier) || 'Bill', title: text(b.title) || 'Title unavailable', ...billDate(b.latest_action_date, b.updated_at), status: text(b.latest_action_description) || 'Status not listed', url: safeUrl(b.openstates_url) }));
    });
  }
  async lookup(data: RecordData) {
    const query = normalizeLocation(data.query);
    if (!this.keys.OPEN_API_KEY) throw new ServiceError('Representative lookup is not configured. The site operator must add the OpenStates API key.', 503);
    for (const [token, entry] of this.confirmations) if (entry.expires <= this.now()) this.confirmations.delete(token);
    let location: ResolvedLocation;
    if (data.confirmation_token !== undefined) {
      const token = text(data.confirmation_token), entry = this.confirmations.get(token);
      if (!entry) throw new ServiceError('This location confirmation expired or was already used. Search again.', 410);
      if (entry.query !== query) throw new ServiceError('The search changed. Search again before confirming a location.', 409);
      this.confirmations.delete(token);
      location = { ...entry.location, approximate: true };
    } else {
      location = await this.geocode(query);
      const assessment = assessLocation(query, location);
      if (assessment.intent === 'zip' || assessment.intent === 'area') location = { ...location, approximate: true };
      if (assessment.requiresConfirmation) {
        const token = crypto.randomUUID();
        this.confirmations.set(token, { query, location, expires: this.now() + 300000 });
        while (this.confirmations.size > 128) this.confirmations.delete(this.confirmations.keys().next().value!);
        return { requires_confirmation: true, confirmation_token: token, entered: query, location, reasons: assessment.reasons, people: [] };
      }
    }
    return { requires_confirmation: false, confirmed_approximate: data.confirmation_token !== undefined, location, people: await this.people(location.lat, location.lng), coverage: 'OpenStates covers state legislators. Federal records appear only when supplied by the provider.' };
  }
  async details(data: RecordData) {
    const [lat, lng] = coordinates(data.lat, data.lng);
    const person = (await this.people(lat, lng)).find(p => p.id === data.id);
    if (!person) throw new ServiceError('This representative is not in the location results. Search again.', 404);
    const result = async (fn: () => Promise<unknown>) => { try { return [await fn(), null] as const; } catch (e) { if (e instanceof ServiceError) return [null, e.message] as const; throw e; } };
    const [[bills, bill_error], [boundary, boundary_error]] = await Promise.all([result(() => this.bills(person)), result(() => this.boundary(person, lat, lng))]);
    return { person_id: person.id, bills, bill_error, bill_provider: person.federal ? 'Congress.gov' : 'OpenStates', bills_fetched: bill_error === null, boundary, boundary_error };
  }
}
