import { it, expect, vi } from 'vitest';
import { CivicService, normalizePerson, billDate } from './service';
import maps from '../shared/map-sources.json';
const person = normalizePerson({ id: 'federal', current_role: { org_classification: 'lower', district: 'FL-21' }, jurisdiction: { id: 'ocd-jurisdiction/country:us/government' } });
const geometry = { type: 'Polygon', coordinates: [[[-81,27],[-80,27],[-80,28],[-81,28],[-81,27]]] };
function fixture() {
  let now = Date.parse('2026-12-11T12:00:00Z');
  const fetcher = vi.fn(async (input: any) => Response.json(String(input).includes('/query') ? { features: [{ properties: { BASENAME: '21', CDSESSN: '119' }, geometry }] } : { name: maps.congress.name, geometryType: 'esriGeometryPolygon' }));
  const service = new CivicService({}, async () => () => {}, fetcher as typeof fetch, () => now);
  return { service, fetcher, setTime: (time: string) => { now = Date.parse(time); } };
}
it('uses the verified archive and session, not a mutable current layer', async () => {
  const { service, fetcher } = fixture(); const result = await service.boundary(person, 27.4475837, -80.3258117);
  expect(result.vintage).toBe('119th Congress'); expect(fetcher.mock.calls[0][0]).toContain('tigerWMS_ACS2025/MapServer/54');
});
it('never returns cached old geometry once the configured term expires', async () => {
  const { service, fetcher, setTime } = fixture(); await service.boundary(person, 27.44, -80.32);
  setTime(maps.congress.validUntil);
  expect((await service.boundary(person, 27.44, -80.32)).geometry).toBeNull(); expect(fetcher).toHaveBeenCalledTimes(2);
});
it.each(['2025-01-03T16:59:59Z','2027-01-03T17:00:00Z','2028-01-01T00:00:00Z'])('does not guess outside term %s', async time => {
  const { service, fetcher, setTime } = fixture(); setTime(time); expect((await service.boundary(person, 27, -80)).geometry).toBeNull(); expect(fetcher).not.toHaveBeenCalled();
});
it('rejects changed metadata even if district numbers stay the same', async () => {
  const { service, fetcher } = fixture(); fetcher.mockResolvedValue(Response.json({ name: '120th Congressional Districts', geometryType: 'esriGeometryPolygon' }));
  await expect(service.boundary(person, 27, -80)).rejects.toThrow('metadata changed');
});
it('rejects geometry from another session despite the same district number', async () => {
  const { service, fetcher } = fixture(); fetcher.mockImplementation(async (input: any) => Response.json(String(input).includes('/query') ? { features: [{ properties: { BASENAME: '21', CDSESSN: '120' }, geometry }] } : { name: maps.congress.name, geometryType: 'esriGeometryPolygon' }));
  expect((await service.boundary(person, 27, -80)).geometry).toBeNull();
});
it('keeps the archived FL-19 point out of incoming FL-22 at the start of the current term', async () => {
  const { service, fetcher, setTime } = fixture();
  setTime(maps.congress.validFrom);
  fetcher.mockImplementation(async input => Response.json(String(input).includes('/query')
    ? { features: [{ properties: { BASENAME: '22', CDSESSN: '120' }, geometry }] }
    : { name: maps.congress.name, geometryType: 'esriGeometryPolygon' }));
  expect((await service.boundary({ ...person, district: 'FL-19' }, 25.9395, -81.7285)).geometry).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it.each([
  ['2026-12-11Tbad', null, { date: null, date_kind: 'unavailable' }],
  ['2026-12-10', '2026-12-11T01:00:00Z', { date: '2026-12-10', date_kind: 'last_action' }],
  [null, '2026-12-11T01:00:00Z', { date: '2026-12-11', date_kind: 'record_updated' }],
  ['2026-02-30', null, { date: null, date_kind: 'unavailable' }],
  ['bad', 'bad', { date: null, date_kind: 'unavailable' }],
])('preserves bill date provenance %s', (action, updated, result) => expect(billDate(action, updated)).toEqual(result));
