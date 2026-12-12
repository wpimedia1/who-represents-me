# Deploy My Rep on Cloudflare

## Architecture

The only supported deployment is a native Cloudflare Worker with built assets in `frontend/dist/client`. It serves the UI and `/api` on the same origin. Never upload raw `frontend/` source. No Docker, Python server, or static Sites adapter is involved.

The maintained instance is Worker `my-rep` at https://my-rep.app. The public workers.dev address and preview URLs are disabled in the deployment configuration. The exact `www.my-rep.app` hostname is attached only to redirect GET/HEAD requests to the canonical HTTPS origin, preserving paths and queries; it never serves a duplicate site. Known `.html` and trailing-slash page aliases normalize in the same redirect. Noncanonical API writes are rejected instead of forwarded. No wildcard DNS or wildcard Worker route is configured by this project; unrecognized hosts reaching the Worker return 421. Owner-managed provider secrets are intentionally separate from source/build/deployment work.

## Deploy Your Fork

1. Use Node.js 22, clone your fork, and run `npm ci`.
2. Edit `wrangler.jsonc`: set your Worker `name`, `vars.SITE_URL` to your real HTTPS origin, and `routes` to your own custom domain. If using only your own workers.dev origin for a fork, explicitly set `workers_dev: true`, remove `routes`, and use that HTTPS origin as SITE_URL. Update the repository deployment assertions for your fork's intentional domain configuration. No account ID is embedded in the configuration.
3. Authenticate to **your own account** with `npx wrangler login`; verify it with `npx wrangler whoami`. For CI use a least-privilege token in the hosting provider's secret settings, never committed source.
4. If changing the domain shown on the social card, run `node scripts/generate-brand-assets.mjs` and review the generated asset.
5. Install browser binaries with `npx playwright install chromium`, then run `npm run verify` and both npm audits.
6. Deploy with `npm run deploy`. This runs the verification gates before `wrangler deploy --keep-vars`. It preserves existing dashboard variables and secrets. The source configuration owns the declared domain and public variables; review configuration before every deploy.
7. Set `OPEN_API_KEY` and `CONGRESS_API_KEY` as **Worker Secrets** under the Worker's runtime **Settings > Variables and Secrets**, with type **Secret**. The separate **Builds** variables section only supplies the build process, not runtime requests. Account-level **Secrets Store** entries alone are not bound to this application. OpenStates is required for lookup; Congress enables federal bills. No API keys belong in frontend variables, logs, URLs rendered to users, or the repository.
8. Run `node scripts/verify-release.mjs https://your-origin`, `npm run test:providers -- https://your-origin`, and `npm run test:live-browser -- https://your-origin`. Public release verification checks the configured canonical redirects as well as metadata/assets. Real-provider checks are separate from fixture tests and can fail because of coverage, quota, or configuration. The health endpoint confirms configuration presence, not key validity.

For local lookup, copy `.dev.vars.example` to `.dev.vars`, enter your own keys, and use `npm run dev` on port 8787. Do not commit that file. Local fixtures need no provider keys. The API does not silently substitute sample records when configuration is absent.

## Connected Builds

Use repository root `/`, branch `main`, and deploy command `npx wrangler deploy --keep-vars`. Wrangler's checked-in `build.command` runs `npm run build:assets` before packaging, including when Cloudflare has no separate build command. The hook compiles/prerenders assets and security metadata without invoking Wrangler again; type generation remains a separate development/verification step. A plain `npx wrangler deploy` also builds the missing assets; the checked-in `keep_vars: true` also preserves undeclared dashboard variables without a CLI flag. No cached or committed `dist` directory is required. GitHub CI runs the full verification suite and dependency audits. Require CI before promoting changes; dashboard integration settings are separate from source configuration. Do not restore the old raw-frontend upload setup.

## Privacy and Capacity

One named Durable Object coordinates production API limits: 40 accepted API requests/minute and geocoder calls at least 1.05 seconds apart without overlap. Only timestamps are persisted. Successful data is cached in memory with TTL, a 256-entry cap, and an 8 MiB serialized-data budget. Upstream JSON is limited to 4 MiB. Errors are not cached. Expired cache entries are removed on subsequent access or object eviction; this is not a promise of immediate physical memory erasure.

The public Nominatim service is for low-volume, user-initiated requests only. No address autocomplete or bulk lookup. Follow its [usage policy](https://operations.osmfoundation.org/policies/nominatim/) and OpenStreetMap tile policy. Before higher traffic, configure a suitable provider through GEOCODER_URL, verify response compatibility, and review quotas/edge controls. The Free plan uses platform CPU limits; no paid upgrade is implied or performed.

OpenStates uses `X-Api-Key`. Congress intentionally uses its provider-compatible `api_key` query parameter; outbound logging must redact it. JSON-only POST bodies are capped at 4096 bytes. API responses are no-store. Explicit application logs contain route category, status, and duration, not addresses or outbound URLs. Automatic invocation logs and traces are disabled for privacy. Review account-level log products and retention separately.

HTML uses strict CSP plus `public, no-cache, no-transform` to prevent analytics injection without weakening CSP. This also disables supported edge HTML transformations; review future injection-dependent features. [Cloudflare documentation](https://developers.cloudflare.com/web-analytics/get-started/).

## Search and Evidence

Five indexable pages: `/`, `/about`, `/how-it-works`, `/data-sources`, `/privacy`. All use My Rep titles, canonical URLs, descriptions, OG metadata, and structured data. `/demo` and errors are noindex; unknown routes return actual 404. Search crawlers are permitted, named training crawlers restricted. Robots rules are voluntary, not access control. No scaled location pages or ranking guarantees.

`build-info.json` identifies source commit, source-tree hash, build time, dirty state, and site. `RELEASE_VERIFICATION.md` records the deployed version and exact verification scope. Evidence-only report changes are excluded from the source-tree hash, so a later documentation commit can be distinguished from a code change.

## Verification and Map Rollover

Run `node scripts/smoke-address.mjs https://your-origin` separately from the named control, at least two seconds apart. Check the current street result, not a hardcoded expectation that the geocoder always returns a particular typo. Never publish confirmation tokens.

`/api/health` reports Worker liveness and `configuration.openstates_key_present` and `configuration.congress_key_present`. The response explicitly says `provider_checks_performed: false`; it makes no claims about key validity, encryption, provider quotas or data. Use the two live commands above. Require the matching public manifest and a successful exit, not merely a saved report. Only use the named public controls, not personal addresses.

1. Check [source configuration](shared/map-sources.json) against [Census archive](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_ACS2025/MapServer) and [current layers](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Legislative/MapServer). On December 11 the latter already described the 120th Congress. Do not substitute it mid-term. Verify layer titles, polygon type, GEOID, CDSESSN, geometry and point containment. Metadata is rechecked every five minutes; cache identity includes source, vintage and revision.
2. At the [Fort Pierce City Hall](https://www.cityoffortpierce.com/1055/Contact-Us) point (27.4475837, -80.3258117), archived layer 54 returned 119/1221 and incoming layer 4 returned 120/1221, with different land areas. At (25.9395, -81.7285), those layers returned 119/1219 and 120/1222. Recheck both; matching numbers alone cannot validate a redraw. Archived layers 56, 58 and 80 returned 12029, 12084 and 12 at City Hall.
3. Confirm the [constitutional term start](https://constitution.congress.gov/constitution/amendment-20/), [representative](https://www.congress.gov/member/brian-mast/M001199) and [district](https://mast.house.gov/our-district/) independently. The current U.S. House interval ends 2027-01-03 17:00 UTC. Suppress an expired, missing or conflicting outline; retain separately available records. No automatic switch or prediction of the next roster.
4. Once effective, review source URL, revision, dates, labels, controls and their references together. Check state vintages separately. Run all gates including real provider/browser checks, then record the deployed version, source and observations. Keep historical demo geometry and its labels separate.

## Restore and Agent Tools

Restore branch `restore/pre-production-cleanup-2026-12-07` preserves the pre-cleanup implementation; older code remains in Git history. Restoring a broken historical deployment is not a working rollback. Durable Object migrations/data do not roll back with code; preserve compatible bindings/classes and never delete the namespace as a rollback shortcut.

Optional Cloudflare agent setup follows [the official instructions](https://developers.cloudflare.com/agent-setup/prompt.md). Agent skills/MCP are user-level tools, not app dependencies or prerequisites for contributors. Never publish OAuth credentials.
