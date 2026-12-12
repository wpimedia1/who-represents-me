import { afterEach, expect, it } from 'vitest';
import { SELF, env, runInDurableObject, reset } from 'cloudflare:test';
import { CivicService } from './service';
import maps from '../shared/map-sources.json';

afterEach(async () => { await reset(); });
it('runs lookup and state/federal details through the Worker with mocked upstream HTTP', async () => {
  const stub = (env as any).CIVIC.getByName('production-coordinator');
  await runInDurableObject(stub, async (instance: any) => {
    const fetcher: typeof fetch = async (input, options) => {
      const url = new URL(String(input));
      if (url.hostname === 'nominatim.openstreetmap.org') return Response.json([{ display_name: 'Detroit, MI', lat: '42.33', lon: '-83.04', addresstype: 'city' }]);
      if (url.hostname === 'v3.openstates.org') {
        expect(new Headers(options?.headers).get('X-Api-Key')).toBe('test-open'); expect(url.searchParams.has('api_key')).toBe(false);
        if (url.pathname === '/people.geo') return Response.json({ results: [
          { id: 'state', name: 'State Official', current_role: { org_classification: 'upper', district: '1' }, jurisdiction: { id: 'ocd-jurisdiction/country:us/state:mi/government' } },
          { id: 'federal', name: 'Federal Official', current_role: { org_classification: 'upper' }, jurisdiction: { id: 'ocd-jurisdiction/country:us/government' }, other_identifiers: [{ scheme: 'bioguide', identifier: 'A000360' }] },
        ] });
        return Response.json({ results: [{ id: 'state-bill', identifier: 'SB 1', title: 'State bill', openstates_url: 'https://openstates.org/test/' }] });
      }
      if (url.hostname === 'api.congress.gov') {
        expect(url.searchParams.get('api_key')).toBe('test-congress');
        return Response.json({ sponsoredLegislation: [{ congress: 119, type: 'S', number: '10', title: 'Federal bill' }] });
      }
      if (url.hostname === 'tigerweb.geo.census.gov') {
        const map = Object.values(maps).find(v => typeof v === 'object' && v.url === url.origin + url.pathname);
        if (map && typeof map === 'object') return Response.json({ name: map.name, geometryType: 'esriGeometryPolygon' });
        return Response.json({ features: [{ type: 'Feature', properties: { BASENAME: '1' }, geometry: { type: 'Polygon', coordinates: [[[-84,42],[-83,42],[-83,43],[-84,42]]] } }] });
      }
      throw new Error('Unexpected upstream');
    };
    instance.service = new CivicService({ OPEN_API_KEY: 'test-open', CONGRESS_API_KEY: 'test-congress' }, () => instance.reserveGeocode(), fetcher);
  });
  const post = (path: string, data: unknown) => SELF.fetch(`${(env as any).SITE_URL}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: (env as any).SITE_URL }, body: JSON.stringify(data) });
  const lookup = await post('/api/lookup', { query: 'Detroit, MI' }); expect(lookup.status).toBe(200);
  const result = await lookup.json() as any; expect(result.people).toHaveLength(2);
  for (const person of result.people) {
    const response = await post('/api/details', { id: person.id, lat: result.location.lat, lng: result.location.lng });
    expect(response.status).toBe(200); expect(response.headers.get('Cache-Control')).toBe('no-store');
    const detail = await response.json() as any;
    expect(detail.bill_error).toBeNull(); expect(detail.boundary_error).toBeNull();
    expect(detail.bills).toHaveLength(1); expect(detail.boundary.geometry.features).toHaveLength(1);
    if (person.id === 'federal') expect(detail.bills[0].url).toBe('https://www.congress.gov/bill/119th-congress/senate-bill/10');
  }
});
