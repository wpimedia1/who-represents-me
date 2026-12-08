async (page) => {
  const base = new URL(page.url()).origin;
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && /Content Security Policy|hydration|React error/i.test(message.text())) errors.push(message.text()); });
  const widths = [1440, 768, 390, 320];
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 700 ? 640 : 900 });
    await page.goto(base);
    const button = page.getByRole('button', { name: 'Find representatives', exact: true });
    await button.waitFor();
    const box = await button.boundingBox();
    if (!box || box.y + box.height > (width < 700 ? 640 : 900)) throw new Error(`CTA below fold at ${width}`);
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error(`Overflow ${width}`);
    await page.screenshot({ path: `output/production-home-${width}.png`, fullPage: true });
  }
  let submits = 0;
  await page.route('**/api/lookup', async route => {
    submits++;
    await new Promise(resolve => setTimeout(resolve, 350));
    await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Test provider unavailable. Please retry.' }) });
  });
  await page.getByRole('textbox', { name: 'Address or city, state' }).fill('Detroit, MI');
  await page.locator('form').evaluate(form => { form.requestSubmit(); form.requestSubmit(); });
  await page.getByRole('alert').waitFor();
  if (submits !== 1) throw new Error(`Duplicate requests: ${submits}`);
  if (await page.getByRole('button', { name: 'Find representatives', exact: true }).isDisabled()) throw new Error('Search did not recover');
  await page.unroute('**/api/lookup');
  await page.reload();
  if (await page.getByRole('textbox', { name: 'Address or city, state' }).inputValue()) throw new Error('Refresh retained search');
  const noJS = await page.context().browser().newContext({ javaScriptEnabled: false });
  const staticPage = await noJS.newPage();
  for (const path of ['/', '/about', '/how-it-works', '/data-sources', '/privacy']) {
    const response = await staticPage.goto(base + path);
    if (response.status() !== 200) throw new Error(`No-JS page failed: ${path}`);
    if (!await staticPage.locator('h1').innerText()) throw new Error(`No-JS content missing: ${path}`);
    if (await staticPage.locator('img:not([alt])').count()) throw new Error(`Missing alt: ${path}`);
  }
  await noJS.close();
  const response = await page.goto(base + '/not-a-page');
  if (response.status() !== 404) throw new Error('Soft 404');
  await page.getByRole('heading', { name: 'That page is not on the map.' }).waitFor();
  await page.goto(base + '/demo');
  await page.getByRole('heading', { name: 'Alex Morgan', exact: true }).waitFor();
  await page.getByRole('button', { name: 'State house 9', exact: true }).click();
  await page.getByRole('heading', { name: 'Jordan Ellis', exact: true }).waitFor();
  await page.goto(base);
  if (errors.length) throw new Error(errors.join('\n'));
  return { passed: true, base, widths, ctaAboveFold: true, duplicateGuard: true, refresh: true, noJavaScriptPages: 5, true404: true, demoSwitch: true, javascriptErrors: errors };
}
