# District Workspace Frontend

React/Vite implementation of the selected Product Design option 2: district map, search/profile rail, contacts, and recent bills. The default route uses the same-origin Python API. `/?demo=1` is a clearly labeled demonstration, not a substitute for live data.

## Run

Start `python server.py` from the repository root after installing/configuring the backend as described in [DEPLOYMENT.md](../DEPLOYMENT.md). Then:

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 4173
```

Vite forwards `/api` to port 8080. For production, `npm run build` writes `dist/client`; the Python server serves it directly on port 8080. A frontend-only static host cannot perform the credentialed lookups. The bundled Sites worker is only a static/demo adapter, not the full deployment.

## Implemented

- Live U.S. location search, representative selection, office contacts, and sourced bills.
- Real Census polygons, map fit/zoom/visibility controls, state outlines for U.S. senators, and explicit source vintage.
- In-flight submission guard, cancellation of stale details, timeouts/retry, clean refresh, missing-data states, and safe source links.
- Responsive desktop/tablet/phone layouts; long live bill titles become stacked entries on phones.
- API keys remain server-side. Never use Vite environment variables for secrets.

## Verification

```sh
npm run build
npm run test:sites
npx --package @playwright/cli playwright-cli -s=civic open http://127.0.0.1:8080/
npx --package @playwright/cli playwright-cli -s=civic run-code --filename=scripts/check-live-ui.js
```

The live check requires backend credentials and internet access. To check the sample workspace on the same production server, use `scripts/check-ui.js`. Ignored `output/` contains browser captures; [design-qa.md](design-qa.md) records the comparison and limitations.

## Source and Assets

Live geometry comes from the backend, not the sample data file. `public/data/districts.json` contains explicit Detroit, Lansing, and Ann Arbor city-center sample polygons retrieved December 6, 2026 from Census TIGERweb BAS 2026 layers 4/5/6: 119th Congressional Districts and 2024 state legislative districts. `node scripts/fetch-districts.mjs` refreshes those layers; review their vintage before changing them. No district shapes are invented.

Street tiles use attributed OpenStreetMap and require internet access. Review provider policies/capacity before public deployment. The welcome-map image is a captured sample map, labeled as an example.

`public/assets/alex.png`, `jordan.png`, and `taylor.png` are ImageGen-created fictional portraits used only in the sample workspace. Prompts requested individual professional head-and-shoulders photographs, natural daylight, green outdoor backgrounds, neutral business clothing, no flags, and no text. Live profiles use provider photos or a clearly missing-photo icon.
