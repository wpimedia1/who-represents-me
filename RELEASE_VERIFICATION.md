# Production Release Verification

Verified December 7, 2026, approximately 8:32 PM America/New_York (2026-12-08 01:32 UTC).

## Status

The built UI and native API are deployed and publicly verified at https://my-rep.app and https://my-rep.wpimedia.workers.dev. The blank-page defect is fixed. **Live representative lookup is not operational yet:** Worker Secrets are absent. The deployed health response reports `lookup_configured: false`, and lookup returns an actionable 503 asking the operator to add the OpenStates key. No fabricated or demo results are substituted.

The owner must set `OPEN_API_KEY` and `CONGRESS_API_KEY` as Cloudflare Worker Secrets. The agent has not uploaded either key. Real OpenStates/Congress/Census lookup flows on the deployed Free plan remain unverified until those secrets are configured. Local mocked tests do not prove production credential validity or production workload capacity.

## Provenance

| Evidence | Observed value |
| --- | --- |
| Worker | `my-rep` |
| Cloudflare version | `c8357e90-bfae-42d1-8d7f-f54b24833ea6` |
| Source base commit | `16ece84f4d4d03bce205213a808463e5f84ae527` |
| Source-tree SHA-256 | `ee63880b2f05b0bede4f00317c2f3b2dc477c71de5959a97fde340554f850763` |
| Build time | `2026-12-08T01:31:21.448Z` |
| Worktree | Dirty: these production changes are not committed or pushed |
| Restore branch | `restore/pre-cloudflare-2026-12-07` at the source base commit |

Both public `build-info.json` responses match the local build manifest exactly. The source-tree hash covers Git-tracked and nonignored candidate source files with their paths; it excludes ignored build/private files and this evidence report to avoid a circular hash. It is evidence of artifact identity, not a signed third-party attestation. Base commit alone does not identify this uncommitted release.

Public manifest: https://my-rep.app/build-info.json

Local machine-readable evidence, intentionally ignored by Git:

- `output/verification-build.json`
- `output/verification-my-rep.app.json`
- `output/verification-my-rep.wpimedia.workers.dev.json`
- `output/production-api-check.json`
- `output/production-home-1440.png`, `production-home-768.png`, `production-home-390.png`, `production-home-320.png`

Reproduce public checks with `node scripts/verify-release.mjs https://my-rep.app`. Run `frontend/scripts/check-production-ui.js` through Playwright on the target origin for browser checks. See DEPLOYMENT.md for commands.

## Root Cause and Corrections

The original Worker version `59738d81-16cc-4152-a99c-4ac5d9f9e298` served raw frontend HTML: empty React root and `/src/main.jsx`, with no working `/api/health`. Uploading source instead of compiled assets caused the blank page.

The replacement deploys compiled, prerendered React assets plus a native TypeScript Worker API and shared Durable Object. It preserves the map-first design, exact identifier matching, Congress query-key authentication, and OpenStates header authentication. It adds validated provider handling, shared persisted rate limits, bounded JSON request bodies, private API responses, sanitized errors/logging, security headers, meaningful static content, and release verification.

Deployment exposed two additional issues, both fixed and retested:

- A custom CPU-limit override was rejected on the Free plan. Removed the override; kept platform defaults. No billing or plan upgrade.
- Cloudflare injected an analytics beacon blocked by CSP. HTML now sends `public, no-cache, no-transform`, preventing injection without broadening CSP. API responses remain `no-store`. Added a regression test and live assertion. This follows [Cloudflare's documented behavior](https://developers.cloudflare.com/web-analytics/get-started/).

Updated README, deployment instructions, security checklist, frontend instructions/design QA, and CI to match the actual Workers architecture. Python/Streamlit and Docker remain explicitly labeled local alternatives; the Sites adapter is static/demo-only.

## Automated Checks

| Check | Result |
| --- | --- |
| Native Worker/service tests in workerd | 71 passed |
| Python API and legacy tests | 58 passed |
| Static Sites adapter tests | 4 passed |
| TypeScript check | Passed |
| Production frontend and prerender build | Passed |
| Wrangler packaging dry run | Passed before publish; actual final deployment also succeeded |
| Root and frontend npm audits | 0 known vulnerabilities |
| Python dependency audit | No known vulnerabilities |
| Git whitespace check | Passed |
| Known local credential scan of public text assets | 2 values checked, 0 matches; no values printed |

Total automated tests: **133 passed**. Python emitted one existing local `.pytest_cache` write-permission warning; tests themselves passed. No unrelated filesystem-permission cleanup was performed. Docker execution remains unverified from the earlier unavailable-daemon condition.

## Live Browser Checks

Playwright passed on https://my-rep.app at 1440, 768, 390, and 320-pixel widths:

- Above-fold search CTA; no document overflow.
- Double submit sends one request; mocked provider error re-enables search.
- Refresh clears search input.
- All five public information/search pages render meaningful content without JavaScript.
- Unknown route returns HTTP 404 and the custom page.
- Labeled sample profile switches correctly.
- No JavaScript exceptions, hydration errors, or detected CSP errors after the injection fix.

The mock outage is deliberately synthetic and is not a real provider-success test. Mobile and social-card screenshots were inspected. Earlier Python live-provider evidence is not counted as Cloudflare proof.

## Ten Launch Requirements

| Requirement | Implementation and verification |
| --- | --- |
| Custom 404 | Worker returns actual 404, custom prerendered page; live and browser checked |
| Above-fold CTA | Search action verified at all four viewport widths |
| Per-page title | Unique titles on public pages and demo; release script checks |
| Per-page description | Unique descriptions; release script checks |
| Open Graph image | Branded 1200 x 630 PNG, metadata, HTTP 200 image response |
| Favicons | SVG, PNG, apple touch icon; live HTTP 200 image responses |
| robots.txt | Search crawlers allowed, API excluded, named training crawlers restricted |
| sitemap.xml | Five canonical pages; excludes demo and API |
| Image alt text | Prerender checks and no-JavaScript page checks; decorative images use empty alt |
| Loading states | Lookup/detail busy states and lazy map indicator; submit lock and recovery tested |

All indexable pages have canonical URLs and structured data. The canonical domain is indexable; workers.dev, demo, and errors receive noindex. Crawlers may choose whether to obey directives; no ranking or indexing guarantee. No scaled location pages were created.

## Live API and Security Observations

- `/api/health`: HTTP 200, native Workers runtime, `lookup_configured: false`.
- Real lookup attempt: HTTP 503, explicit missing-configuration message, no credentials or internals disclosed.
- Invalid input: HTTP 400. Cross-origin browser-style request: HTTP 403. Oversized JSON: HTTP 413.
- Unknown API returns JSON 404. Raw source and `.streamlit/secrets.toml` return 404.
- API cache policy is no-store. Public HTTPS and HSTS verified.
- Congress query authentication remains intentional; proxy tracing must redact `api_key`. OpenStates uses `X-Api-Key`. Transport behavior has mocked regression coverage.
- No login, logout, password reset, or user-account subsystem exists; those controls are N/A, not silently omitted from an existing auth system.
- Automatic invocation logs/traces are disabled; application logs omit addresses and credentialed URLs. Account-level logging, alerting, deployment access, and edge abuse rules still require operator review.

## Remaining Actions

1. Owner adds both provider keys as Worker Secrets, then run real state/federal lookup and boundary/bill checks on the live runtime.
2. Commit/push this tested source before relying on repository-triggered Cloudflare builds. This pass deployed directly with Wrangler; GitHub was not updated.
3. Verify connected Workers Builds settings against DEPLOYMENT.md. Dashboard integration, operator alerts, and account-level security policies were not silently changed.

Cloudflare agent tooling/OAuth setup is recorded separately in CLOUDFLARE_SETUP.md. Nothing in this report claims the missing provider setup is complete.
