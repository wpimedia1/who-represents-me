# My Rep

A map-first civic lookup workspace: representatives, sourced district boundaries, office contacts, and recent sponsored bills. Independent project, not a government service.

## Production

Target: https://my-rep.app, Cloudflare Worker `my-rep`. React is prerendered and hydrated; the native TypeScript API runs on Workers. A shared Durable Object coordinates provider limits. Never upload raw `frontend/` as a static site.

Node.js 22, from the repository root:

```sh
npm ci
npm run build
npm run check
npm test
npm run verify:release
npm run dev
```

Local preview: http://127.0.0.1:8787. Local secrets can use ignored `.dev.vars`; production secrets belong in Cloudflare. `OPEN_API_KEY` enables OpenStates lookup; `CONGRESS_API_KEY` enables federal bills. Never use `VITE_*` for credentials. See [deployment](DEPLOYMENT.md), [release evidence](RELEASE_VERIFICATION.md), and [security checklist](SECURITY_CHECKLIST.md).

## Data and Behavior

- Nominatim provides U.S. geocoding. City and ZIP results are approximate.
- OpenStates supplies officials and state bills. Federal coverage depends on upstream records; Congress bills require an authoritative Bioguide identifier. No fuzzy matching.
- Census geometry is versioned: 119th Congressional Districts, 2024 state legislative districts, and 2026 state boundaries for U.S. senators. These are not guaranteed current election boundaries.
- Missing data and provider failures are explicit. No fabricated boundaries or substitute officials.
- Search uses POST, not browser URLs. Refresh clears the search; no address is saved to browser storage. Temporary memory caches have expiry and entry limits.
- `/demo` is a labeled fictional sample, not indexable. `/?demo=1` redirects there.
- OpenStates uses `X-Api-Key`; Congress retains its provider-compatible `api_key` query parameter. Outbound logs must redact query credentials.

## Repository

```text
cloudflare/                # production Worker, service, workerd tests
wrangler.jsonc             # production bindings, assets, domain, logging
frontend/                  # React UI, assets, prerender, browser checks
scripts/verify-release.mjs # local/live release verification
scripts/generate-brand-assets.mjs
DEPLOYMENT.md
SECURITY_CHECKLIST.md
CLOUDFLARE_SETUP.md
RELEASE_VERIFICATION.md
server.py                  # retained local Python API alternative
streamlit_app.py           # retained local Streamlit alternative
tests/                     # Python API and legacy tests
Dockerfile                 # alternative Python container, not Workers
compose.yaml
.github/workflows/ci.yml
```

The Sites adapter in `frontend/worker/` is static/demo-only. Python alternatives remain available with their requirements files; they do not power Cloudflare. CI checks Workers, frontend adapter, Python tests, and dependencies. MIT license.
