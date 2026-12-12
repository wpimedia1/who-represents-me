import { describe, it, expect, vi } from 'vitest';
import { CivicService, ServiceError, coordinates, normalizeLocation, normalizePerson, safeUrl, validGeometry } from './service';
import maps from '../shared/map-sources.json';
const basePerson = { id: 'ocd-person/test', name: 'Test Official', current_role: { org_classification: 'upper', district: '1' }, jurisdiction: { id: 'ocd-jurisdiction/country:us/state:mi/government', name: 'Michigan' } };
const polygon = { type: 'Polygon', coordinates: [[[-84, 42], [-83, 42], [-83, 43], [-84, 42]]] };
function service(payload: unknown) { const fetcher = vi.fn(async (input?: any) => { const map = Object.values(maps).find(v => typeof v === 'object' && String(input).startsWith(v.url + '?')); return Response.json(map && typeof map === 'object' ? { name: map.name, geometryType: 'esriGeometryPolygon' } : payload); }); return { value: new CivicService({ OPEN_API_KEY: 'test-open', CONGRESS_API_KEY: 'test-congress' }, async () => () => {}, fetcher as typeof fetch, () => Date.parse('2026-12-11T12:00:00Z')), fetcher }; }
describe('validation', () => {
  it.each([
    ['  detroit   mi  ', 'detroit mi'],
    [' Detroit ,,,  MI, ', 'Detroit, MI'],
    ['DETROIT\tMI', 'DETROIT MI'],
    ['48201', '48201'],
    ['Ｄｅｔｒｏｉｔ， ＭＩ', 'Detroit, MI'],
    ["  123   O'Connor St.\nDetroit , MI  ", "123 O'Connor St. Detroit, MI"],
  ])('accepts ordinary location formatting: %s', (input, expected) => expect(normalizeLocation(input)).toBe(expected));
  it.each([null, 123, '', ' , , ', 'x'.repeat(201)])('rejects invalid normalized location %s', value => expect(() => normalizeLocation(value)).toThrow(ServiceError));
  it.each(['javascript:alert(1)', 'data:text/html,x', '//evil.test', 'https://user:secret@example.com', null])('rejects unsafe URL %s', value => expect(safeUrl(value)).toBeNull());
  it('preserves HTTPS links', () => expect(safeUrl('https://example.com/')).toBe('https://example.com/'));
  it.each([[null, 0], ['', 0], [true, 0], [NaN, 0], [91, 0], [0, 181], [Infinity, 0]])('rejects coordinates %s %s', (a, b) => expect(() => coordinates(a, b)).toThrow(ServiceError));
  it('accepts finite numeric coordinates', () => expect(coordinates('42', '-83')).toEqual([42, -83]));
  it.each([{}, null, { type: 'Polygon', coordinates: [] }, { type: 'Point', coordinates: [0, 0] }])('rejects invalid geometry', geometry => expect(validGeometry(geometry)).toBe(false));
  it('accepts real polygon structure', () => expect(validGeometry(polygon)).toBe(true));
  it('does not classify unknown federal roles as senators', () => expect(normalizePerson({ ...basePerson, current_role: {}, jurisdiction: { id: 'ocd-jurisdiction/country:us/government' } }).chamber).toBe('unknown'));
  it('normalizes missing and malformed optional fields', () => expect(normalizePerson({ ...basePerson, current_role: 'bad', jurisdiction: null, links: [null], offices: [null] }).offices).toEqual([]));
});
describe('provider contracts', () => {
  it('calls native Worker fetch without changing its receiver', async () => {
    const value = new CivicService({}, async () => () => {});
    await expect(value.get('Runtime check', 'data:application/json,%7B%22ok%22%3Atrue%7D')).resolves.toEqual({ ok: true });
  });
  it('distinguishes invalid JSON from a connection failure without exposing the response', async () => {
    const value = new CivicService({}, async () => () => {}, (async () => new Response('<html>private-upstream-data</html>')) as typeof fetch);
    await expect(value.get('Location search', 'https://example.com')).rejects.toThrow('Location search returned an invalid response. Please try again later.');
  });
  it('normalizes a lookup before geocoding without guessing a different place', async () => {
    const { value } = service({});
    const geocode = vi.spyOn(value, 'geocode').mockResolvedValue({ name: 'Detroit, MI', lat: 42, lng: -83, approximate: true });
    vi.spyOn(value, 'people').mockResolvedValue([]);
    await value.lookup({ query: '  detroit ,,,  mi  ' });
    expect(geocode).toHaveBeenCalledWith('detroit, mi');
  });
  it('identifies fork geocoding traffic with the configured origin', async () => {
    const fetcher = vi.fn(async () => Response.json([{ lat: '42', lon: '-83', display_name: 'Test city' }]));
    const value = new CivicService({ SITE_URL: 'https://fork.example' }, async () => () => {}, fetcher as typeof fetch);
    await value.geocode('Test city');
    expect(new Headers((fetcher.mock.calls[0] as any)[1].headers).get('User-Agent')).toBe('MyRep/1.0 (+https://fork.example/about)');
  });
  it('bounds provider bodies even without Content-Length', async () => {
    const value = new CivicService({}, async () => () => {}, (async () => new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(4 * 1024 * 1024 + 1)); c.close(); } }))) as typeof fetch);
    await expect(value.get('Provider', 'https://example.com')).rejects.toThrow('too much data');
  });
  it('rejects declared oversized provider bodies before parsing', async () => {
    const value = new CivicService({}, async () => () => {}, (async () => new Response('{}', { headers: { 'Content-Length': '9999999' } })) as typeof fetch);
    await expect(value.get('Provider', 'https://example.com')).rejects.toThrow('too much data');
  });
  it('evicts by serialized byte budget, not only entry count', async () => {
    const { value } = service({}); const load = vi.fn(async () => 'x'.repeat(3 * 1024 * 1024));
    await value.cached(['one'], 60, load); await value.cached(['two'], 60, load); await value.cached(['three'], 60, load);
    await value.cached(['one'], 60, load); expect(load).toHaveBeenCalledTimes(4);
  });
  it('expires successful cache entries', async () => {
    const { value } = service({}); const load = vi.fn(async () => 'record');
    await value.cached(['one'], 0, load); await value.cached(['one'], 60, load); expect(load).toHaveBeenCalledTimes(2);
  });
  it('uses OpenStates header auth and identifiers', async () => {
    const { value, fetcher } = service({ results: [basePerson] }); await value.people(42, -83);
    const [url, options] = fetcher.mock.calls[0] as any;
    expect(options.headers).toEqual({ 'X-Api-Key': 'test-open' }); expect(url).not.toContain('test-open'); expect(new URL(url).searchParams.getAll('include')).toContain('other_identifiers'); expect(options.redirect).toBe('manual');
  });
  it('intentionally preserves Congress query auth and public bill links', async () => {
    const { value, fetcher } = service({ sponsoredLegislation: [{ congress: 119, type: 'S', number: '10', title: 'Test', latestAction: { actionDate: '2026-12-07' } }] });
    const person = normalizePerson(basePerson); person.federal = true; person.bioguide = 'A000360';
    const bills = await value.bills(person); expect(new URL(fetcher.mock.calls[0][0] as string).searchParams.get('api_key')).toBe('test-congress'); expect(bills[0].url).toBe('https://www.congress.gov/bill/119th-congress/senate-bill/10');
    expect(bills[0]).toMatchObject({ date: '2026-12-07', date_kind: 'last_action' });
  });
  it('retains state ordering and distinguishes update-only records from actions', async () => {
    const { value } = service({ results: [{ id: 'new', updated_at: '2026-12-10T00:00:00Z' }, { id: 'old', latest_action_date: '2026-10-11', updated_at: '2026-12-08' }] });
    expect(await value.bills(normalizePerson(basePerson))).toMatchObject([{ id: 'new', date_kind: 'record_updated' }, { id: 'old', date_kind: 'last_action' }]);
  });
  it('refuses fuzzy federal resolution', async () => { const { value, fetcher } = service({}); const person = normalizePerson(basePerson); person.federal = true; await expect(value.bills(person)).rejects.toThrow('authoritative Bioguide'); expect(fetcher).not.toHaveBeenCalled(); });
  it('redacts raw credential-bearing errors', async () => {
    const value = new CivicService({}, async () => () => {}, (async () => { throw new Error('url?api_key=secret-private'); }) as typeof fetch);
    await expect(value.get('Congress.gov', 'https://api.congress.gov')).rejects.toThrow('could not be reached');
    try { await value.get('Congress.gov', 'https://api.congress.gov'); } catch (e) { expect(String(e)).not.toContain('secret-private'); }
  });
  it.each([301, 302, 401, 403, 429, 500])('handles HTTP %s without following redirects', async status => {
    const value = new CivicService({}, async () => () => {}, (async () => new Response('', { status })) as typeof fetch); await expect(value.get('Provider', 'https://example.com')).rejects.toBeInstanceOf(ServiceError);
  });
  it.each([null, [], {}, { results: [null], sponsoredLegislation: [null] }])('rejects malformed bill data', async payload => {
    const { value } = service(payload); await expect(value.bills(normalizePerson(basePerson))).rejects.toThrow('invalid bill list');
  });
  it('does not cache failed requests', async () => { const { value } = service({}); const fail = vi.fn(async () => { throw new ServiceError('unavailable'); }); await expect(value.cached(['key'], 60, fail)).rejects.toThrow(); expect(await value.cached(['key'], 60, async () => 'recovered')).toBe('recovered'); });
  it('caches successes', async () => { const { value, fetcher } = service({ results: [] }); await value.people(42, -83); await value.people(42, -83); expect(fetcher).toHaveBeenCalledTimes(1); });
  it.each([['MI-13', true], ['013', true], ['MI-12', false], ['', false]])('matches district %s without fuzzy names', async (district, expected) => {
    const { value } = service({ features: [{ properties: { BASENAME: '13', CDSESSN: '119' }, geometry: polygon }] });
    const person = normalizePerson(basePerson); person.chamber = 'congress'; person.district = district as string;
    expect(Boolean((await value.boundary(person, 42, -83)).geometry)).toBe(expected);
  });
  it('uses state outlines for senators', async () => { const { value, fetcher } = service({ features: [{ geometry: polygon }] }); const person = normalizePerson(basePerson); person.chamber = 'federal-senate'; expect((await value.boundary(person, 42, -83)).vintage).toBe('2025 state boundaries'); expect(fetcher.mock.calls[1][0]).toContain('tigerWMS_ACS2025/MapServer/80/query'); });
  it('retains boundary on bill failure', async () => { const { value } = service({}); vi.spyOn(value, 'people').mockResolvedValue([normalizePerson(basePerson)]); vi.spyOn(value, 'bills').mockRejectedValue(new ServiceError('Bills unavailable')); vi.spyOn(value, 'boundary').mockResolvedValue({ geometry: null, message: 'No match' }); const result = await value.details({ id: basePerson.id, lat: 42, lng: -83 }); expect(result.bill_error).toBe('Bills unavailable'); expect(result.boundary).toEqual({ geometry: null, message: 'No match' }); });
  it('rejects a person outside location results', async () => { const { value } = service({ results: [] }); await expect(value.details({ id: 'not-found', lat: 42, lng: -83 })).rejects.toThrow('not in the location results'); });
  it.each([{}, { query: '' }, { query: 'x'.repeat(201) }, { query: 5 }])('validates lookup text', async data => { await expect(service({}).value.lookup(data)).rejects.toThrow('2-200 characters'); });
});
