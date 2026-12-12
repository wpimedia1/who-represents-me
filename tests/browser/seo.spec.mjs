import { test, expect } from '@playwright/test';
import { pages } from '../../frontend/src/pages.mjs';

const publicPages = pages.filter(p => !p.noindex);
test('public pages: rendered metadata, hierarchy, navigation and mobile usability', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  const errors = [], samples = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', m => { if (m.type() === 'error' && /Content Security Policy|hydration|React error/i.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => {
    window.lab = { lcpMs: null, layoutShiftSum: 0 };
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) window.lab.lcpMs = e.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.lab.layoutShiftSum += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  const headings = new Set();
  const origin = (await (await page.request.get('/build-info.json')).json()).site;
  for (const p of publicPages) {
    const response = await page.goto(p.path);
    expect(response.status()).toBe(200);
    if (new URL(response.url()).origin === origin) expect(response.headers()['x-robots-tag'] || '').not.toMatch(/noindex/i);
    else expect(response.headers()['x-robots-tag']).toBe('noindex');
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveTitle(p.title);
    await expect(page.locator('html')).toHaveAttribute('lang', /^en/);
    await expect(page.locator('meta[name=viewport]')).toHaveAttribute('content', /width=device-width/);
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content', p.description);
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'index, follow');
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', origin + p.path);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', origin + p.path);
    await expect(page.locator('img:not([alt])')).toHaveCount(0);
    if (p.path === '/') {
      expect(await page.locator('.welcome-map img').evaluate(img =>
        img.naturalWidth === Number(img.getAttribute('width')) && img.naturalHeight === Number(img.getAttribute('height')))).toBe(true);
    }
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toBeVisible();
    headings.add(await page.locator('h1').innerText());
    const levels = await page.locator('h1,h2,h3,h4,h5,h6').evaluateAll(els => els.map(e => Number(e.tagName[1])));
    expect(levels[0]).toBe(1);
    expect(levels.every((n, i) => !i || n <= levels[i - 1] + 1)).toBe(true);
    const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    expect(schema).toMatchObject({ url: origin + p.path, description: p.description, dateModified: p.updated, '@type': p.path === '/' ? 'WebSite' : 'WebPage' });
    if (p.heading) {
      await expect(page.locator('h1')).toHaveText(p.heading);
      await expect(page.locator('time')).toHaveAttribute('datetime', p.updated);
      await expect(page.locator('time')).toHaveText(new Date(p.updated).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' }));
    }
    for (const target of publicPages) await expect(page.locator(`.site-footer a[href="${target.path}"]`)).toBeVisible();
    for (const el of await page.locator('.site-footer nav a, .topbar a, .topbar button, .search-block form button').all()) {
      const box = await el.boundingBox();
      expect(box?.height, p.path + ' ' + await el.innerText()).toBeGreaterThanOrEqual(44);
      expect(box?.width).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), p.path).toBe(true);
    await page.waitForFunction(() => window.lab.lcpMs !== null, null, { timeout: 5000 });
    samples.push({ path: p.path, ...await page.evaluate(() => ({ ...window.lab, ttfbMs: performance.getEntriesByType('navigation')[0].responseStart })) });
  }
  expect(headings.size).toBe(publicPages.length);
  expect(errors).toEqual([]);
  await testInfo.attach('lab-samples', { body: JSON.stringify(samples), contentType: 'application/json' });
});
