async (page) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.setViewportSize({ width: 1440, height: 1024 });
  await page.goto("http://127.0.0.1:8080/?demo=1");
  await page
    .getByRole("heading", { name: "Alex Morgan", exact: true })
    .waitFor();
  await page.locator(".leaflet-tile-loaded").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "output/desktop.png" });
  const firstShape = await page
    .locator(".leaflet-overlay-pane path")
    .first()
    .getAttribute("d");
  await page
    .getByRole("button", { name: "State house 9", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Jordan Ellis", exact: true })
    .waitFor();
  const secondShape = await page
    .locator(".leaflet-overlay-pane path")
    .first()
    .getAttribute("d");
  if (firstShape === secondShape)
    throw new Error("District boundary did not change");
  await page.getByRole("button", { name: "Toggle district boundary" }).click();
  if (
    (await page
      .locator(".leaflet-overlay-pane path")
      .first()
      .getAttribute("fill-opacity")) !== "0"
  )
    throw new Error("Boundary did not hide");
  await page.getByRole("button", { name: "Toggle district boundary" }).click();
  await page.getByRole("button", { name: "Fit district in view" }).click();
  await page.getByRole("button", { name: "HB 5623", exact: true }).click();
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "View contact options", exact: true })
    .click();
  await page.getByRole("link", { name: "Open official directory" }).waitFor();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page
    .getByRole("textbox", { name: "Location", exact: true })
    .fill("Unknown town");
  await page
    .getByRole("button", { name: "Find representatives", exact: true })
    .click();
  await page.getByRole("alert").waitFor();
  await page.getByRole("button", { name: "Lansing, MI", exact: true }).click();
  await page
    .getByRole("button", { name: "State house 77", exact: true })
    .waitFor();
  await page
    .getByRole("textbox", { name: "Location", exact: true })
    .fill("Ann Arbor");
  await page
    .getByRole("button", { name: "Find representatives", exact: true })
    .click();
  await page.getByRole("button", { name: "U.S. House 6", exact: true }).click();
  await page
    .getByRole("heading", { name: "Taylor Brooks", exact: true })
    .waitFor();
  await page.reload();
  await page
    .getByRole("heading", { name: "Alex Morgan", exact: true })
    .waitFor();
  for (const width of [390, 320, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    if (overflow) throw new Error(`Page overflow at ${width}`);
    await page
      .getByRole("button", { name: "State house 9", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Jordan Ellis", exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "State senate 1", exact: true })
      .click();
    await page.screenshot({
      path: `output/mobile-${width}.png`,
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1440, height: 1024 });
  await page.screenshot({ path: "output/desktop-final.png" });
  if (errors.length) throw new Error(errors.join("\n"));
  return "PASS: chamber/profile/boundary switching, boundary toggle, fit map, bill/contact dialogs, unsupported search, three cities, reload, 320/390/768px overflow checks; zero browser errors.";
}
