import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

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
      await page.getByRole('textbox', { name: 'Address or city, state' }).fill('  detroit ,, mi  ');
      const lookupResponse = page.waitForResponse(r => new URL(r.url()).pathname === '/api/lookup', { timeout: 65000 });
      const detailResponse = page.waitForResponse(r => new URL(r.url()).pathname === '/api/details', { timeout: 65000 });
      // Avoid an unhandled rejection if lookup fails before details can start.
      void detailResponse.catch(() => {});
      await page.getByRole('button', { name: 'Find representatives', exact: true }).click();
      const lookup = await lookupResponse;
      const result = await lookup.json();
      assert(lookup.ok(), result.error || `Lookup HTTP ${lookup.status()}`);
      assert(result.people?.length, 'No live representatives returned');
      const details = await detailResponse;
      const detail = await details.json();
      assert(details.ok(), detail.error || `Details HTTP ${details.status()}`);
      assert(!detail.bill_error, detail.bill_error);
      assert(!detail.boundary_error, detail.boundary_error);
      assert(detail.boundary?.geometry, detail.boundary?.message || 'No live district boundary');
      await page.locator('.leaflet-overlay-pane path').first().waitFor();
      assert.equal(await page.locator('#profile-name').textContent(), result.people[0].name);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal page overflow');
      assert.deepEqual(errors, [], 'Browser runtime/CSP errors');
      await page.screenshot({ path: `output/live-browser-${width}.png`, fullPage: true });
      const record = { width, representatives: result.people.length, chamber: result.people[0].chamber, bills: detail.bills.length, boundary: true, passed: true };
      evidence.results.push(record);
      console.log(JSON.stringify(record));
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  await writeFile('output/live-browser.json', JSON.stringify(evidence, null, 2) + '\n');
}
