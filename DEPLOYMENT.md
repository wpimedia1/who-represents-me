# Cloudflare Production Deployment

## Target and Build

Native Worker `my-rep`, account `f72f403eea20387b0eda5a402af2d5cf`, custom domain https://my-rep.app. Alternate origin https://my-rep.wpimedia.workers.dev receives noindex. `wrangler.jsonc` is the configuration source. Assets are built into `frontend/dist/client`. Raw `frontend/index.html` references development source and must never be deployed directly.

Node.js 22, commands from repository root:

```sh
npm ci
npm run build
npm run check
npm test
npm run verify:release
npm run dry-run
npx wrangler deploy
node scripts/verify-release.mjs https://my-rep.wpimedia.workers.dev
node scripts/verify-release.mjs https://my-rep.app
```

Build generates binding types and prerendered HTML; run it before checking/testing. For connected Workers Builds use root `/`, production branch `main`, build command `npm ci && npm run build && npm run check && npm test && npm run verify:release`, deploy command `npx wrangler deploy`. Never set the upload directory to `frontend/`. Dashboard build integration is an operator setting, not automatically configured by these files.

## Secrets

The owner sets these in Worker Settings > Variables and Secrets as **Secrets**, not plaintext variables:

- `OPEN_API_KEY`: OpenStates, sent in `X-Api-Key`.
- `CONGRESS_API_KEY`: Congress.gov, intentionally sent as `api_key` query authentication for compatibility.

No provider keys are uploaded by the agent. Secrets are not frontend build variables. Local Workers can use ignored `.dev.vars`; Python's `.streamlit/secrets.toml` is not loaded by Workers. `/api/health` indicates configuration presence, not validity. Test a real lookup after setting keys. Never log request bodies, credentialed outbound URLs, or raw upstream exceptions.

## Runtime and Limits

One named `CivicCoordinator` Durable Object coordinates the API. It persists only rate-limit timestamps, not searched addresses or provider responses. Shared cap: 40 API requests/minute. Geocoder calls are at least 1.05 seconds apart with no overlap. Busy requests return 429 and Retry-After. Memory caches are entry-bounded with logical expiry, purged on subsequent access, and lost on eviction. Failed upstream responses are not cached.

Public Nominatim is low-volume only: no autocomplete or bulk geocoding. Follow the [usage policy](https://operations.osmfoundation.org/policies/nominatim/); change operator-controlled `GEOCODER_URL` and verify response compatibility before scaling. Respect tile/provider quotas. Shared limits do not replace edge abuse protection.

API bodies are limited to 4096 bytes, JSON-only, same-origin for browser calls, and non-cacheable. Inputs/provider records are validated; source links require HTTPS. Automatic invocation logs and traces are disabled. Explicit API logs contain route category, status, and duration only. Review account-level logging separately. The Worker applies HTTPS redirect, HSTS, CSP, framing and MIME protections.

## Pages and Search

Five indexable pages: `/`, `/about`, `/how-it-works`, `/data-sources`, `/privacy`. Meaningful prerendered HTML, unique titles/descriptions, canonical URLs, social metadata, structured data. `/demo` and unknown routes are noindex; unknown routes return a real custom 404. Above-fold search CTA, image alt attributes, and lookup/map/detail loading states. Branded PNG social image, SVG/PNG favicons, apple touch icon, robots.txt, sitemap.xml, and llms.txt. Search crawlers allowed; named training crawlers restricted. Robots instructions are voluntary, not access control. No scaled location pages or ranking guarantees.

## Evidence and Restore

`build-info.json` records source commit, dirty state, source-tree SHA-256, build time, and routes. Verification emits ignored JSON under `output/`. Compare public and local build manifests. [RELEASE_VERIFICATION.md](RELEASE_VERIFICATION.md) records observed results and limitations.

Restore branch `restore/pre-cloudflare-2026-12-07` preserves `16ece84f4d4d03bce205213a808463e5f84ae527`. The original static deployment was broken; restoring it is not a working application rollback. Durable Object migrations/data are not rolled back with code. Retain `CIVIC` and its class; use compatible versions for future rollbacks. Do not delete the namespace as a recovery shortcut.

## Local Alternatives

Python/Flask: install `requirements-api.txt`, build frontend, run `python server.py` on localhost:8080. Vite's dev proxy targets that server. Streamlit is a legacy local option. Docker/Compose builds the Python alternative, not Workers. Container execution requires a working Docker daemon and is not certified by Workers tests.

The current account is on the Free plan. No custom CPU limit is set; platform defaults apply. Provider-backed smoke tests must confirm real workloads fit those limits before claiming full operational readiness. No paid upgrade is performed by this configuration.

HTML responses use public, no-cache, no-transform to prevent Cloudflare analytics injection without relaxing CSP. API responses remain no-store. This follows https://developers.cloudflare.com/web-analytics/get-started/ and also prevents supported edge HTML transformations; review any future feature that requires script injection.
