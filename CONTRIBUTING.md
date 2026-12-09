# Contributing to My Rep

Use Node.js 22 and the root npm scripts. The app is Cloudflare Workers plus React, not Python or Docker. Codespaces installs that same toolchain and opens port 8787.

## Workflow

```sh
npm ci
npm run build
npx playwright install chromium
npm run verify
```

During development use `npm run dev`. For optional Vite hot reload, run `npm --prefix frontend run dev` alongside the Worker; its API proxy points to port 8787. The normal Worker preview is the authoritative full-app check.

The default tests require no credentials. Provider-response fixtures are limited to tests. A native workerd fetch test also checks the real runtime's calling convention without external traffic. Browser tests verify success, loosely formatted city/ZIP input, long mobile content, source/contact dialogs, safe text rendering, missing district labels, double-submit locking, refresh mid-request, stale-detail cancellation, partial outages/retry, and the labeled demo at 1440/768/390/320 widths. Location normalization tests cover repeated spaces/commas and Unicode; no fuzzy place or representative matching is added.

To test a deployed origin without changing it, set BASE_URL to that origin and run `npm run test:browser`. Those browser tests intercept lookup/details in the test browser only; they do not prove real credentials. `npm run test:providers -- https://your-origin` separately tests actual provider calls after you set your keys. Never paste keys or searched private addresses into issues or test artifacts.

`npm run test:live-browser -- https://your-origin` is a separate opt-in headless desktop/mobile check with no response interception. It submits a loosely formatted public city query and requires real representatives, bills, and a district polygon. It records the public build manifest and screenshots under ignored `output/`. Run it only against an origin you operate with configured providers; it consumes provider quota and is not part of credential-free CI.

Keep the exact product name My Rep across UI, page metadata, structured data, social assets, README, and current notes. Keep real GitHub repository links intact. Do not use fabricated records, similar-name federal matching, or infer statewide representation from absent district data. The supported demo is explicitly labeled and never a live-data fallback.

Before a PR: run the complete verification and audits, review `git diff --check`, update CHANGELOG.md for behavior changes, and reconcile documentation. Do not commit `.dev.vars`, `.env`, caches, generated builds, screenshots, or test credentials. Fork deployment configuration must target your own account/domain; see DEPLOYMENT.md.
