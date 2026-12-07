async (page) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1024 });
  await page.goto('http://127.0.0.1:8080/');
  await page.getByRole('textbox', { name: 'Address or city, state' }).fill('Detroit, MI');
  await page.getByRole('button', { name: 'Find representatives', exact: true }).click();
  await page.locator('.person-row').first().waitFor({ timeout: 65000 });
  await page.locator('.table-scroll tbody tr').first().waitFor({ timeout: 45000 });
  await page.locator('.leaflet-overlay-pane path').nth(1).waitFor({ timeout: 45000 });
  await page.waitForFunction(() => [...document.querySelectorAll('.leaflet-tile')].every(img => img.complete), { timeout: 15000 });
  await page.screenshot({ path: 'output/live-desktop.png', fullPage: true });
  const count = await page.locator('.person-row').count();
  const bills = await page.locator('.table-scroll tbody tr').count();
  const name = await page.locator('#profile-name').innerText();
  await page.locator('.bill-link').first().click();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('link', { name: 'Read the source record' }).waitFor();
  await page.keyboard.press('Escape');
  for (const width of [390, 320, 768]) {
    await page.setViewportSize({ width, height: 844 });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error(`Live overflow at ${width}`);
    if (width < 700 && await page.locator('.bill-title').first().evaluate(el => el.getBoundingClientRect().width < 200)) throw new Error(`Bill title too narrow at ${width}`);
    if (width < 700 && await page.locator('.table-scroll').evaluate(el => el.scrollWidth > el.clientWidth)) throw new Error(`Bill cards clipped at ${width}`);
    await page.screenshot({ path: `output/live-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 1024 });
  await page.reload();
  if (await page.locator('.person-row').count()) throw new Error('Refresh retained private location unexpectedly');
  let submits = 0;
  await page.route('**/api/lookup', async route => {
    submits++;
    await new Promise(resolve => setTimeout(resolve, 500));
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ location: { name: 'Test', lat: 42, lng: -83, approximate: true }, people: [], coverage: 'Test' }) });
  });
  await page.getByRole('textbox', { name: 'Address or city, state' }).fill('Detroit, MI');
  await page.locator('form').evaluate(form => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await page.getByText('No representatives returned for this location. Try a full address.').waitFor();
  if (submits !== 1) throw new Error(`Duplicate submit sent ${submits} requests`);
  await page.unroute('**/api/lookup');
  await page.route('**/api/lookup', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Test: provider unavailable. Try again.' }) }));
  await page.getByRole('textbox', { name: 'Address or city, state' }).fill('Detroit, MI');
  await page.getByRole('button', { name: 'Find representatives', exact: true }).click();
  await page.getByRole('alert').waitFor();
  if (await page.getByRole('button', { name: 'Find representatives', exact: true }).isDisabled()) throw new Error('Submit remained disabled after error');
  await page.unroute('**/api/lookup');
  await page.reload();
  await page.getByRole('textbox', { name: 'Address or city, state' }).fill('Detroit, MI');
  await page.getByRole('button', { name: 'Find representatives', exact: true }).click();
  await page.locator('.table-scroll tbody tr').first().waitFor({ timeout: 45000 });
  await page.screenshot({ path: 'output/live-final.png', fullPage: true });
  if (errors.length) throw new Error(errors.join('\n'));
  return { result: 'PASS', representatives: count, bills, initialProfile: name, checked: 'Real lookup, real boundary, real bills, source dialog, mobile widths, refresh, provider-error recovery; no JS exceptions' };
}
