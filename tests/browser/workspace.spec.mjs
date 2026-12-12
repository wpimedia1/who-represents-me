import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Browser-only fixtures. No test data or credentials are installed in the Worker.
const districts = JSON.parse(readFileSync(new URL('../../frontend/public/data/districts.json', import.meta.url)));
const people = [
  { id: 'test-senate', name: 'Test State Senator', role: 'Senator', chamber: 'senate', district: '1', federal: false },
  { id: 'test-house', name: 'Test State Representative', role: 'Representative', chamber: 'house', district: '', federal: false },
  { id: 'test-federal', name: 'Test US Senator', role: 'Senator', chamber: 'federal-senate', district: '', federal: true },
  { id: 'test-congress', name: 'Test US Representative', role: 'Representative', chamber: 'congress', district: 'MI-13', federal: true },
].map(p => ({ ...p, jurisdiction: 'Michigan', party: 'Not listed', image: null, website: 'https://example.org/office', offices: [{ name: 'District office', address: 'Test office address', phone: '555-0100', email: 'office@example.org' }] }));
const location = { name: 'Detroit, MI', lat: 42.3314, lng: -83.0458, approximate: true };
const billTitle = 'Public infrastructure and community services legislation '.repeat(5) + '<img src=x onerror="window.injected=true">';
const details = id => ({
  bills: [{ id: `${id}-bill`, identifier: id === 'test-senate' ? 'SB 1' : 'HB 2', title: billTitle, status: 'In committee', date: '2026-12-07', date_kind: 'last_action', url: 'https://example.org/bill' }],
  bill_error: null, boundary_error: null,
  boundary: { geometry: districts.locations[0].districts.senate, vintage: '2024 state legislative districts', source: 'https://tigerweb.geo.census.gov/', message: null },
});
const failures = new WeakMap();
test.beforeEach(async ({ page }) => {
  const errors = []; failures.set(page, errors);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && /Content Security Policy|hydration|React error/i.test(m.text())) errors.push(m.text()); });
  // Keep tests independent of a third-party tile server, including its quotas.
  await page.route('https://tile.openstreetmap.org/**', route => route.abort());
});
test.afterEach(async ({ page }) => { expect(failures.get(page)).toEqual([]); });
async function mockSuccess(page, delay = 0) {
  let count = 0;
  await page.route('**/api/lookup', async route => {
    expect(route.request().method()).toBe('POST'); count++;
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    await route.fulfill({ json: { location, people, coverage: 'Test fixture' } });
  });
  await page.route('**/api/details', route => route.fulfill({ json: details(route.request().postDataJSON().id) }));
  return () => count;
}
async function search(page) {
  await page.getByRole('textbox', { name: 'Address or city, state' }).fill('Detroit, MI');
  await page.getByRole('button', { name: 'Find representatives', exact: true }).click();
}

test('branding, CTA, metadata, no-JS pages and real 404', async ({ page, browser, baseURL }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Find Your Representatives and District | My Rep');
  await expect(page.locator('.brand')).toHaveText('My Rep');
  const box = await page.getByRole('button', { name: 'Find representatives', exact: true }).boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize().height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const context = await browser.newContext({ javaScriptEnabled: false });
  const staticPage = await context.newPage();
  for (const path of ['/', '/about', '/how-it-works', '/data-sources', '/privacy']) {
    expect((await staticPage.goto(baseURL + path)).status()).toBe(200);
    await expect(staticPage.locator('h1')).not.toBeEmpty();
    await expect(staticPage.locator('img:not([alt])')).toHaveCount(0);
    await expect(staticPage.locator('meta[property="og:site_name"]')).toHaveAttribute('content', 'My Rep');
  }
  await context.close();
  expect((await page.goto('/not-a-page')).status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'That page is not on the map.' })).toBeVisible();
});

test('successful lookup, map, contacts, long bills, escaping and district labels', async ({ page }) => {
  await mockSuccess(page); await page.goto('/'); await search(page);
  await expect(page.locator('#profile-name')).toHaveText(people[0].name);
  await expect(page.locator('.leaflet-overlay-pane path').first()).toBeAttached();
  await expect(page.locator('.bill-title')).toHaveText(billTitle);
  await expect(page.locator('.bill-title img')).toHaveCount(0);
  expect(await page.evaluate(() => window.injected)).toBeUndefined();
  await expect(page.getByRole('link', { name: 'Official website' })).toHaveAttribute('href', 'https://example.org/office');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator('img:not([alt])')).toHaveCount(0);
  expect(await page.locator('.person-row').evaluateAll(rows => rows.every(row => row.scrollWidth <= row.clientWidth))).toBe(true);
  await page.locator('.bill-link').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Read the source record' })).toHaveAttribute('href', 'https://example.org/bill');
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
  const tabs = page.getByRole('group', { name: 'District chamber' });
  await expect(tabs.getByRole('button', { name: /State house/ })).toHaveText('State houseDistrict unavailable');
  await expect(tabs.getByRole('button', { name: /U.S. Senate/ })).toHaveText('U.S. SenateStatewide');
  await page.screenshot({ path: `output/browser-success-${page.viewportSize().width}.png`, fullPage: true });
});

test('loosely formatted locations are submitted without strict address validation', async ({ page }) => {
  await mockSuccess(page); await page.goto('/');
  await expect(page.getByText(/City and state or ZIP code works too/)).toBeVisible();
  for (const query of ['  detroit ,, mi  ', '48201']) {
    await page.getByRole('textbox', { name: 'Address or city, state' }).fill(query);
    const request = page.waitForRequest('**/api/lookup');
    await page.getByRole('button', { name: 'Find representatives', exact: true }).click();
    expect((await request).postDataJSON().query).toBe(query.trim());
    await expect(page.locator('#profile-name')).toHaveText(people[0].name);
    await expect(page.locator('button[type="submit"]')).toBeEnabled();
  }
});

test('duplicate submit, loading and refresh while lookup is running', async ({ page }) => {
  const count = await mockSuccess(page, 500); await page.goto('/');
  await page.getByRole('textbox', { name: 'Address or city, state' }).fill('Detroit, MI');
  await page.locator('form').evaluate(form => { form.requestSubmit(); form.requestSubmit(); });
  await expect(page.locator('button[type="submit"]')).toBeDisabled();
  await expect(page.locator('#profile-name')).toHaveText(people[0].name); expect(count()).toBe(1);
  await page.reload(); await expect(page.locator('#location')).toHaveValue('');
  await search(page); await expect(page.locator('button[type="submit"]')).toBeDisabled();
  await page.reload(); await expect(page.locator('#location')).toHaveValue('');
  await expect(page.locator('.person-row')).toHaveCount(0);
  await expect(page.locator('button[type="submit"]')).toBeEnabled();
});

test('provider failure recovers and empty results are explicit', async ({ page }) => {
  await page.route('**/api/lookup', route => route.fulfill({ status: 503, json: { error: 'OpenStates unavailable. Please retry.' } }));
  await page.goto('/'); await search(page);
  await expect(page.getByRole('alert')).toHaveText('OpenStates unavailable. Please retry.');
  await expect(page.locator('button[type="submit"]')).toBeEnabled();
  await page.unroute('**/api/lookup');
  await page.route('**/api/lookup', route => route.fulfill({ json: { location, people: [] } }));
  await search(page); await expect(page.getByText('No representatives returned for this location. Try a full address.')).toBeVisible();
});

test('uncertain address requires a keyboard-confirmed candidate before any representative appears', async ({ page }) => {
  await mockSuccess(page); await page.unroute('**/api/lookup'); let calls = 0;
  await page.route('**/api/lookup', async route => {
    calls++; const body = route.request().postDataJSON();
    await route.fulfill({ json: body.confirmation_token ? { location, people, confirmed_approximate: true } : { requires_confirmation: true, confirmation_token: 'test-candidate', entered: body.query, location: { ...location, name: 'US Highway 1, ZIP 34650' }, reasons: ['The ZIP differs from the ZIP entered.'], people: [] } });
  });
  await page.goto('/'); await page.locator('#location').fill('100 N US Highway 1, Fort Pierce, FL 34950');
  await page.getByRole('button', { name: 'Find representatives', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Confirm resolved location' })).toBeVisible();
  await expect(page.locator('.person-row')).toHaveCount(0); expect(calls).toBe(1);
  const confirm = page.getByRole('button', { name: 'Use this approximate location', exact: true });
  await confirm.focus(); await page.keyboard.press('Enter');
  await expect(page.locator('#profile-name')).toHaveText(people[0].name); expect(calls).toBe(2);
  await expect(page.getByText(/approximate point you confirmed/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('editing or refreshing a confirmation does not reuse a stale candidate', async ({ page }) => {
  await page.route('**/api/lookup', route => route.fulfill({ json: { requires_confirmation: true, confirmation_token: 'test', entered: route.request().postDataJSON().query, location, reasons: ['Uncertain address'], people: [] } }));
  await page.goto('/'); await search(page);
  await expect(page.getByRole('button', { name: 'Use this approximate location' })).toBeVisible();
  await page.locator('#location').fill('New search');
  await expect(page.getByRole('button', { name: 'Use this approximate location' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Find representatives', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Use this approximate location' })).toBeVisible();
  await page.reload(); await expect(page.locator('#location')).toHaveValue('');
  await expect(page.locator('.person-row')).toHaveCount(0); await expect(page.getByRole('button', { name: 'Use this approximate location' })).toHaveCount(0);
});

test('bill dates distinguish action, record update and unavailable provenance', async ({ page }) => {
  await mockSuccess(page); await page.unroute('**/api/details');
  await page.route('**/api/details', route => route.fulfill({ json: { ...details('test-senate'), bills: ['last_action','record_updated','unavailable'].map((kind, i) => ({ ...details('test-senate').bills[0], id: `dated-${i}`, date_kind: kind, date: kind === 'unavailable' ? null : '2026-12-07' })) } }));
  await page.goto('/'); await search(page);
  await expect(page.locator('td.date').nth(0)).toContainText('Last action');
  for (const cell of await page.locator('td.date').all()) await expect(cell).toBeVisible();
  await expect(page.locator('td.date').nth(1)).toContainText('Record updated');
  await expect(page.locator('td.date').nth(2)).toHaveText('Date unavailable');
  await page.locator('.bill-link').nth(1).click();
  await expect(page.getByRole('dialog')).toContainText('Record updated: 2026-12-07');
});

test('late details cannot overwrite the newly selected profile', async ({ page }) => {
  await mockSuccess(page); await page.unroute('**/api/details');
  await page.route('**/api/details', async route => {
    const id = route.request().postDataJSON().id;
    if (id === 'test-senate') await new Promise(resolve => setTimeout(resolve, 800));
    await route.fulfill({ json: details(id) });
  });
  await page.goto('/'); await search(page);
  await expect(page.locator('#profile-name')).toHaveText(people[0].name);
  await page.locator('.person-row').filter({ hasText: people[3].name }).click();
  await expect(page.locator('#profile-name')).toHaveText(people[3].name);
  await expect(page.locator('.data-footer')).toContainText('Source: Congress.gov');
  await expect(page.locator('.bill-link')).toHaveText('HB 2');
  await page.waitForTimeout(900);
  await expect(page.locator('.bill-link')).toHaveText('HB 2');
});

test('partial bill outage retains map and retry restores bills', async ({ page }) => {
  await mockSuccess(page); await page.unroute('**/api/details'); let calls = 0;
  await page.route('**/api/details', route => route.fulfill({ json: ++calls === 1 ? { ...details('test-senate'), bills: null, bill_error: 'Bills unavailable. Please retry.' } : details('test-senate') }));
  await page.goto('/'); await search(page);
  await expect(page.locator('.leaflet-overlay-pane path').first()).toBeAttached();
  await expect(page.getByRole('alert')).toContainText('Bills unavailable');
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.locator('.bill-link')).toHaveText('SB 1');
});

test('demo is labeled, independently functional and noindex', async ({ page }) => {
  const response = await page.goto('/demo'); expect(response.headers()['x-robots-tag']).toBe('noindex');
  await expect(page.getByRole('heading', { name: 'Alex Morgan', exact: true })).toBeVisible();
  await expect(page.getByText('Fictional profiles for this preview')).toBeVisible();
  await page.getByRole('button', { name: 'State house 9', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Jordan Ellis', exact: true })).toBeVisible();
});
