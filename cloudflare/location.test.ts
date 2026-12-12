import { describe, it, expect, vi } from 'vitest';
import { assessLocation } from './location';
import { CivicService } from './service';
const road = { name: 'US Highway 1, Glidden Park, 34650', lat: 27.4451728, lng: -80.3259134, approximate: true, feature_type: 'road', postcode: '34650', house_number: '' };
const building = { ...road, name: 'Fort Pierce City Hall, 100, US Highway 1, 34950', lat: 27.4475837, lng: -80.3258117, approximate: false, feature_type: 'amenity', postcode: '34950', house_number: '100' };
const query = '100 N US Highway 1, Fort Pierce, FL 34950';
function fixture() {
  let now = 1000;
  const value = new CivicService({ OPEN_API_KEY: 'fixture' }, async () => () => {}, undefined, () => now);
  const geocode = vi.spyOn(value, 'geocode').mockResolvedValue(road);
  const people = vi.spyOn(value, 'people').mockResolvedValue([]);
  return { value, geocode, people, advance: () => { now += 300001; } };
}
describe('address precision and confirmation', () => {
  it.each([
    [query, road, true], ['100 N US Highway 1 Fort Pierce FL', road, true],
    [query, building, false], ['100 N US Highway 1, FL 34950-1234', building, false],
    ['100 N US Highway 1 Apt 3, FL 34950', building, false],
    ['101 N US Highway 1, FL 34950', building, true],
    ['PO Box 100, FL 34950', building, true], ['123', road, true],
    ['1st Avenue, Fort Pierce, FL', road, true],
    ['Fort Pierce City Hall, Fort Pierce, FL', building, false],
    ['34950', { ...road, feature_type: 'postcode', postcode: '34950' }, false],
    ['Fort Pierce, FL', { ...road, feature_type: 'city' }, false],
    ['fort pierce fl 34950', { ...road, feature_type: 'city', postcode: '34950' }, false],
    ['Main Street, Fort Pierce FL', { ...road, feature_type: 'city' }, true],
    ['100 n us highway 1 fort pierce fl 34950', road, true],
    ['100 Main St, FL 34950', { ...building, postcode: '' }, true],
    [query, { ...building, house_number: '' }, true],
  ])('assesses %s without inventing address precision', (input, location, confirm) => {
    expect(assessLocation(input, location).requiresConfirmation).toBe(confirm);
  });
  it('does not call OpenStates until the exact candidate is confirmed; tokens are one-use', async () => {
    const { value, people, geocode } = fixture();
    const pending = await value.lookup({ query });
    expect(pending.requires_confirmation).toBe(true); expect(people).not.toHaveBeenCalled();
    const token = pending.confirmation_token;
    await expect(value.lookup({ query: '101 Main St', confirmation_token: token })).rejects.toMatchObject({ status: 409 });
    await expect(value.lookup({ query, confirmation_token: 'altered' })).rejects.toMatchObject({ status: 410 });
    await value.lookup({ query, confirmation_token: token, lat: 0, lng: 0 });
    expect(people).toHaveBeenCalledWith(road.lat, road.lng); expect(geocode).toHaveBeenCalledTimes(1);
    await expect(value.lookup({ query, confirmation_token: token })).rejects.toMatchObject({ status: 410 });
  });
  it('expires confirmations, including on a new service instance after eviction', async () => {
    const { value, advance, people } = fixture(); const pending = await value.lookup({ query }); advance();
    await expect(value.lookup({ query, confirmation_token: pending.confirmation_token })).rejects.toMatchObject({ status: 410 });
    await expect(fixture().value.lookup({ query, confirmation_token: pending.confirmation_token })).rejects.toMatchObject({ status: 410 });
    expect(people).not.toHaveBeenCalled();
  });
  it('caps pending confirmations and rejects the evicted oldest token', async () => {
    const { value } = fixture(); const first = await value.lookup({ query });
    for (let i = 0; i < 128; i++) await value.lookup({ query });
    await expect(value.lookup({ query, confirmation_token: first.confirmation_token })).rejects.toMatchObject({ status: 410 });
  });
  it('synthetic boundary-adjacent candidates cannot silently pick the other district', async () => {
    const { value, geocode, people } = fixture();
    people.mockImplementation(async lat => [{ id: lat === road.lat ? 'district-A' : 'district-B' } as any]);
    const pending = await value.lookup({ query }); expect(people).not.toHaveBeenCalled();
    geocode.mockResolvedValue(building);
    const accurate = await value.lookup({ query: 'Fort Pierce City Hall, Fort Pierce, FL' });
    expect(accurate.people[0].id).toBe('district-B');
    const confirmed = await value.lookup({ query, confirmation_token: pending.confirmation_token });
    expect(confirmed.people[0].id).toBe('district-A'); expect(confirmed.location.approximate).toBe(true);
  });
  it('consumes a token before awaiting a provider, preventing concurrent reuse', async () => {
    const { value, people } = fixture(); const pending = await value.lookup({ query });
    people.mockRejectedValue(new Error('provider failed'));
    const first = value.lookup({ query, confirmation_token: pending.confirmation_token });
    await expect(value.lookup({ query, confirmation_token: pending.confirmation_token })).rejects.toMatchObject({ status: 410 });
    await expect(first).rejects.toThrow('provider failed');
  });
});
