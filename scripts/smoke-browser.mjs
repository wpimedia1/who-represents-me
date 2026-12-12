import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { CONTROL, verifyLookup, verifyDetails } from './provider-verification.mjs';

// Opt-in live provider check. No routes or responses are intercepted.
const base = new URL(process.argv[2] || 'http://127.0.0.1:8787').origin;
const evidence = { target: base, checkedAt: new Date().toISOString(), build: null, results: [] };
const manifest = await fetch(new URL('/build-info.json', base));
assert(manifest.ok, 'Build manifest unavailable');
evidence.build = await manifest.json();
await mkdir('output', { recursive: true });
const browser = await chromium.launch();
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: width < 700 ? 844 : 1000 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && /Content Security Policy|hydration|React error/i.test(message.text())) errors.push(message.text());
    });
    try {
      assert.equal((await page.goto(base)).status(), 200);
      await page.getByRole('textbox', { name: 'Address or city, state' }).fill(CONTROL.query);
      const lookupResponse = page.waitForResponse(r => new URL(r.url()).pathname === '/api/lookup', { timeout: 65000 });
      const detailResponse = page.waitForResponse(r => new URL(r.url()).pathname === '/api/details', { timeout: 65000 });
      // Avoid an unhandled rejection if lookup fails before details can start.
      void detailResponse.catch(() => {});
      await page.getByRole('button', { name: 'Find representatives', exact: true }).click();
      const lookup = await lookupResponse;
      const result = await lookup.json();
      assert(lookup.ok(), result.error || `Lookup HTTP ${lookup.status()}`);
      const { state, federal } = verifyLookup(result);
      const details = await detailResponse;
      const detail = await details.json();
      assert(details.ok(), detail.error || `Details HTTP ${details.status()}`);
      const stateCheck = verifyDetails(detail, state, result.location);
      const outline = page.locator('.leaflet-overlay-pane path[fill="#159b95"]').first();
      await outline.waitFor();
      assert.equal(await page.locator('#profile-name').textContent(), result.people[0].name);
      const federalResponse = page.waitForResponse(r => new URL(r.url()).pathname === '/api/details' && r.request().postDataJSON()?.id === federal.id, { timeout: 65000 });
      await page.locator('.person-row').filter({ hasText: federal.name }).click();
      const federalHttp = await federalResponse, federalDetail = await federalHttp.json();
      assert(federalHttp.ok(), federalDetail.error || 'Federal details failed');
      const federalCheck = verifyDetails(federalDetail, federal, result.location);
      await page.waitForFunction(name => document.querySelector('#profile-name')?.textContent === name, federal.name);
      await page.getByText('Source: Congress.gov', { exact: true }).waitFor();
      await page.locator('.map-key').filter({ hasText: 'U.S. House district ' + federal.district }).waitFor({ state: 'attached' });
      await outline.waitFor();
      if (federalDetail.bills.length) {
        await page.locator('.bill-link').first().waitFor();
        assert.deepEqual(await page.locator('.bill-link').allTextContents(), federalCheck.billIds);
        const labels = { last_action: 'Last action', record_updated: 'Record updated', unavailable: 'Date unavailable' };
        assert.deepEqual(await page.locator('td.date span').allTextContents(), federalCheck.dateKinds.map(k => labels[k]));
      } else await page.getByText('No recent sponsored bills were returned.', { exact: true }).waitFor();
      await page.locator('.map').scrollIntoViewIfNeeded();
      await page.waitForFunction(() => [...document.querySelectorAll('.leaflet-tile')].some(tile => tile.complete && tile.naturalWidth > 0));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal page overflow');
      assert.deepEqual(errors, [], 'Browser runtime/CSP errors');
      await page.screenshot({ path: `output/live-browser-${width}.png`, fullPage: true });
      const record = { width, control: CONTROL.version, representatives: result.people.length, stateBills: detail.bills.length, federalBills: federalDetail.bills.length, federalBioguide: federal.bioguide, federalProvider: federalDetail.bill_provider, boundary: true, passed: true };
      evidence.results.push({ ...record, expected: CONTROL, checks: [stateCheck, federalCheck] });
      console.log(JSON.stringify(record));
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  await writeFile('output/live-browser.json', JSON.stringify(evidence, null, 2) + '\n');
}
