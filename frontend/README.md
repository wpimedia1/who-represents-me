# District Workspace Frontend

React/Vite implementation of selected Product Design option 2: district map, search/profile rail, contacts, and bills. Production uses the same-origin native Cloudflare API. `/demo` is a labeled fictional sample, not live data.

## Build and Run

Use root `npm ci`, `npm run build`, then `npm run dev` for the complete local Worker on port 8787. See [deployment instructions](../DEPLOYMENT.md). The root build prerenders pages and generates Worker security metadata. Never upload raw frontend source. Vite's optional dev server still proxies port 8080 for the retained Python alternative.

`dist/client` contains production assets. The bundled Sites adapter is static/demo-only, not a credentialed API. `npm run build` in this directory produces a non-indexable preview; root `npm run build` selects the canonical production build.

## Verification

From this directory, after starting the root local Worker:

```sh
npm run test:sites
npx --package @playwright/cli playwright-cli -s=production open http://127.0.0.1:8787/
npx --package @playwright/cli playwright-cli -s=production run-code --filename=scripts/check-production-ui.js
```

The browser script uses the open page's origin. It checks four viewport widths, above-fold CTA, duplicate submission, actionable error recovery, clean refresh, no-JavaScript public content, real 404, and sample profile switching. It deliberately mocks one provider failure, so it does not establish provider credential validity. Older `check-live-ui.js` and `check-ui.js` target the Python alternative on port 8080. Screenshots in ignored `output/` are evidence, not website dependencies. See [design QA](design-qa.md) and [release evidence](../RELEASE_VERIFICATION.md).

## Sources and Assets

Live geometry comes from the API, not sample data. `public/data/districts.json` contains Detroit, Lansing, and Ann Arbor city-center sample polygons retrieved December 6, 2026 from Census TIGERweb BAS 2026 layers 4/5/6: 119th Congressional Districts and 2024 state legislative districts. `scripts/fetch-districts.mjs` refreshes them; review vintage before changes. No invented district geometry.

Street tiles use attributed OpenStreetMap. The welcome map is a labeled example capture. `public/assets/alex.png`, `jordan.png`, and `taylor.png` are generated fictional demo portraits; live profiles use provider photos or a missing-photo indicator. Branded social/favicons are reproducible with root `node scripts/generate-brand-assets.mjs`.
