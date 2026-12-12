# My Rep Release Verification

## December 11, 2026 Repair Pass

All six current repairs verified on the application release below. See [issue ledger](REPAIR_PLAN.md) and [search review](SEO_AUDIT.md). The December 9 results below belong to the previous release, not the new code.

- Baseline 536aa1b, Cloudflare connected build 481d9e7e-62d0-436b-8680-fdca73074812, active version e9171357-d58a-4aa5-ab0b-2b18e4bfca5b before publication. Restore branch codex/pre-audit-repairs-2026-12-11.
- R06: the [repository](https://github.com/wpimedia1/who-represents-me) API and public HTML both returned the corrected My Rep description and https://my-rep.app homepage. No slug change.
- Cloudflare subdomain settings: enabled=false, previews_enabled=false. Custom domains exactly my-rep.app and www.my-rep.app. One DNS inventory page, no wildcard names. The literal wildcard and a test hostname did not resolve. Worker and sampled preview returned 404. Zone Worker routes and build history returned 403; connected build evidence comes from GitHub checks. No secret values inspected or uploaded.
- Direct Census validation: [control points and rollover](DEPLOYMENT.md). The four archived polygons contained the Fort Pierce public point. The 120th-Congress map is not enabled early. Incoming-term production validation remains blocked until effective.
- First local run: all 44 workspace cases passed; four new SEO tests flagged the same 32.4px footer target. Fixed the target to 44px and corrected the Detroit preview's declared width from 1018 to the actual 860px before rerunning. Both dependency audits found zero known vulnerabilities.

- Corrected run: 149 Worker tests, 28 verifier/repository tests and 48 browser tests passed (225 total, no skips). Type checks and the release HTML/asset verifier passed. The final mobile stylesheet was included in Wrangler's browser rebuild. Reviewed both phone screenshots; the fixture suite intentionally simulates tile failure.
- Local Chromium lab: 20 page/viewport samples. Initial observed LCP 180-1452 ms, navigation response start 26-261 ms; initial shift sums 0.000-0.002 rounded. Not full-session CLS, INP, Search Console or real-user measurements. Browser report contains per-route lab attachments.

### Verified application and public controls

- [Application commit 37c21fa](https://github.com/wpimedia1/who-represents-me/commit/37c21fab60628848c4c0a49dc9afbfd24f8d243e). [GitHub CI 48932406751](https://github.com/wpimedia1/who-represents-me/actions/runs/48932406751) and Workers Builds: my-rep 1c142f58-6753-432a-868c-397b2688a81c succeeded. Cloudflare confirmed 100% on version 5734a19b-0484-4eeb-b59e-110bcde5d3f6, built 2026-12-12T04:45:22.084Z (December 11 Eastern).
- Git blob digest, downloaded Linux verification artifact and clean public build agreed: b8a3644d63b272b3f53db1f3f2029f43371363b664f519edbc53d350243a9d66. The application release hash covers the plan; updating this ledger changes the next tree digest. Only RELEASE_VERIFICATION.md is excluded. Compare [current manifest](https://my-rep.app/build-info.json) to its own matching CI run, not by assuming later documentation commits have identical hashes.
- Root npm run verify passed, including Wrangler packaging 75 assets. Staged whitespace check passed. Both npm audits also passed on Linux. CI browser artifact: 48 passed, zero skipped, failures or retries.
- Public HTML, JS, CSP hashes, link/404 behavior, schema, canonical URLs, [robots](https://my-rep.app/robots.txt), [five-URL sitemap](https://my-rep.app/sitemap.xml), llms.txt, HTTP/www and path redirects passed. The SVG/PNG icons, touch icon, social card and example map matched the source bytes. Four browser checks of all five live pages passed. Public lab LCP 248-1664 ms, response start 51-390 ms, initial shift sums 0.000-0.003 rounded. Not field data.
- R01: 100 N US Highway 1, Fort Pierce, FL 34950 returned a road at 27.4451728, -80.3259134, no house number and ZIP 34650. Production required confirmation and returned zero people. Accepting that exact approximate point returned five people including FL-21. The named City Hall query returned an amenity at 27.4475837, -80.3258117, ZIP 34950. This is not evidence of a real wrong-district assignment.
- R02/R04: City Hall returned five people. State Senate 29 / 12029 and U.S. House FL-21 / 1221 / M001199 passed district identity, dated polygon structure and point containment checks. Five OpenStates and five Congress.gov bills were returned; examples SB 42 and HR 10890. Unintercepted Chromium at 1440 and 390 selected the U.S. House profile, awaited its own details, verified polygon, loaded street tiles, source, rendered IDs and date labels, and passed overflow/runtime checks. Not nationwide coverage or a guarantee against later upstream changes.
- R03: [health](https://my-rep.app/api/health) was 200 no-store with both presence flags true and provider_checks_performed false. Actual provider results above are distinct from configuration checks; successful results can use the documented cache.
- R05: both sampled providers returned Last action dates. Record updated and Date unavailable branches were verified by local tests, not claimed as live samples. No permanent address, confirmation handle or credentials in evidence.
- Search submission: the ten-item implementation and production review passed. No Search Console submission, property verification, indexing, real-user performance, manual-action or ranking outcome is claimed. See [search review](SEO_AUDIT.md).

## Historical December 9 Release

Verified December 9, 2026. This historical report distinguishes source tests, public deployment behavior, real provider access, and controls that could not be inspected.

## Published Release and Provenance

- Application commit: `f17234a06f1fb9f8b202a2aac65f0375d49fa740` ([source](https://github.com/wpimedia1/who-represents-me/commit/f17234a06f1fb9f8b202a2aac65f0375d49fa740)).
- Lookup correction: `c256b0c6f178785095e2adfcfdb4286d51b98e16`.
- Cloudflare connected build: `5bb158e1-7eed-4826-98e1-559e055f6241`, successful.
- Cloudflare version: `435e28bd-f962-47fe-ab14-c888ee040f01`.
- Public build time: `2026-12-09T20:39:27.192Z`.
- Public source-tree SHA-256: `a8e2d2f2580021242a70d3b2caed88dd34ad40907a011fee3231ff3b70cb32b9`.
- Public build worktree: clean. Downloaded Linux CI evidence independently matches the public commit and source hash.
- GitHub CI: [48399985097, passed](https://github.com/wpimedia1/who-represents-me/actions/runs/48399985097), including fresh-checkout packaging, full verification and dependency audits.
- Live identity: [build-info.json](https://my-rep.app/build-info.json).

This report is an evidence-only follow-up to that application commit. Its later commit/build timestamp may differ; RELEASE_VERIFICATION.md is deliberately excluded from the source hash. This is reproducible provenance, not a signed security attestation. Raw Windows/Linux source hashes can differ because of line endings; the independent comparison above uses Linux CI versus Cloudflare.

## Actual Corrections

Native Worker fetch was stored unbound and then invoked as a service method. Cloudflare rejected its receiver before an outbound request completed; arrow-function mocks had hidden the defect. A native workerd data-URL regression failed before binding fetch to globalThis and passed afterward. Actual production provider calls now pass too.

Location input now normalizes Unicode presentation forms, repeated spaces and commas. City/state and ZIP inputs do not require perfect street formatting. Arbitrary spelling correction is not claimed, and approximate locations remain labeled. Network, timeout, unreadable-response and no-location errors are distinguished without exposing provider URLs or keys. Congress query authentication and OpenStates X-Api-Key were not changed.

The routing correction disables workers.dev and preview URLs, adds only the exact www redirect alias, rejects unrecognized hostnames, and canonicalizes HTTPS and known page aliases without losing query strings. API POST bodies on aliases are rejected rather than redirected. A local-development redirect-loop regression was found by the browser suite and corrected before publication; the complete suite then passed.

## Domains and Redirects

| Public check | Observed result |
| --- | --- |
| https://my-rep.app/ | 200; canonical site |
| HTTP apex /about.html with query | One 308 to HTTPS /about with the query preserved |
| HTTP and HTTPS www.my-rep.app | One 308 to canonical HTTPS, including normalized path and query |
| my-rep.wpimedia.workers.dev | 404; no application served |
| Sampled Worker preview hostname | 404; no application served |
| Literal *.my-rep.app and sampled arbitrary subdomain | Public DNS NXDOMAIN when checked |
| Unknown host reaching the Worker | Unit-tested 421, no redirect and noindex |

No wildcard DNS record or wildcard Worker route was added. Shared workers.dev DNS may still resolve to Cloudflare even when the Worker address is disabled; DNS resolution alone does not mean the site is served. Public sampling is not a complete DNS-zone inventory. The connector denied DNS-record and Worker-settings inspection; those account-level inventories are explicitly unverified.

## Your Ten-Item Checklist

Your supplied seo-audit instructions also require redirect-chain/loop checks and HTTP/HTTPS, www/non-www, and trailing-slash consistency. These are included above, not excluded merely because the ten-item list does not spell out redirects.

| Requested item | Verified implementation and evidence |
| --- | --- |
| 1. Custom 404 page | Unknown paths return actual HTTP 404 with branded recovery links; public release checks and browser tests. |
| 2. CTA above the fold | Find representatives submit button visible within the initial viewport at 1440, 768, 390 and 320 widths. |
| 3. Meta title per page | Unique prerendered titles ending in My Rep; public HTML and no-JavaScript checks. |
| 4. Meta description per page | Unique descriptions on all information/demo pages; public release assertions. |
| 5. Open Graph image | My Rep 1200x630 card, title/site identity and alt metadata; live bytes match source. |
| 6. Favicon set | SVG, 32px PNG and Apple touch icon return 200 with expected content types; live bytes match source. |
| 7. robots.txt | Canonical sitemap reference, API restrictions, search-bot access and separate named training-bot restrictions. Robots is not access control. |
| 8. sitemap.xml | Five canonical indexable pages, excluding demo and API routes. |
| 9. Alt text on every image | Static HTML and rendered successful browser flows checked; decorative images use empty alt, meaningful images retain descriptions. |
| 10. Loading states | Lookup/details pending states, duplicate-submit prevention, refresh, late-response cancellation and explicit retry tested. |

AI-search support includes server-rendered information pages, structured data, source/limitation disclosures, search crawler access and llms.txt. Programmatic SEO does not justify fictional or thin location pages: dynamic/private location searches are not published as a crawlable directory. No indexing, citation or ranking guarantee is made.

## Remaining Original Request Coverage

| Request | Implementation and verification |
| --- | --- |
| Exact My Rep name/domain | UI, metadata, structured data, social assets and current guides use My Rep/my-rep.app. Valid wpimedia1/who-represents-me links remain unchanged. |
| Chosen district UI | Map-first workspace preserved, shared district component, official contacts and recent bills; real desktop/mobile flows verified. |
| Cloudflare-only runtime | Native Worker and built React assets; no retained Flask, Streamlit, Docker, Compose, Python requirements or Sites adapter. Earlier implementations remain in Git history. |
| Fresh connected builds | Nonrecursive build:assets hook packages a fresh checkout; CI repeats direct dry-run packaging and the real connected build succeeded. |
| Open-source forks and Codespaces | Node/Workers instructions; own account/domain/keys; ignored private configuration; no account ID embedded. Codespaces launches the Worker. |
| Repository housekeeping | Tracked-file inventory, runtime/dependency assertions, Markdown link checks, named-import review and public-asset caller checks. All retained public assets have callers. No new deletions were required in this pass. |
| Backups/history | Existing cleanup restore branch retained; codex/pre-geocoder-fix-2026-12-09 and codex/pre-canonical-routing-2026-12-09 pushed. No destructive commands, force-push or history rewrite. Historical vc deletion remains in history. |
| Provider transport | Server-side Congress api_key query and OpenStates X-Api-Key unchanged; fixture contract tests plus successful real-provider requests. Query-key proxy/log exposure remains documented. No Google API is used. |
| Federal matching/missing data | Authoritative identifiers only; no similar-name guessing, invented districts or live-data demo substitution. Missing districts remain unavailable, not Statewide; U.S. Senate statewide label remains valid. |
| Security and errors | Input/coordinate/identifier validation, React escaping, safe external links, request/upstream/cache budgets, strict headers, shared rate/geocoder limits and sanitized errors; security checklist updated. These are safeguards, not fabricated fallback data. |
| Auth/access controls | Login/logout/password reset are N/A: no accounts, passwords, sessions or saved records. The read-only public API is intentionally public; browser origin checks are not authentication. |
| State and mobile | Duplicate submits, refresh mid-flow, cancellation, partial outages/retry, long content and overflow checked at four widths. |
| No silent edits/key handling | Changes announced; private configuration preserved; no rotated key values read, requested or uploaded. Browser bundles contain no provider credential identifiers. |
| Documentation | README, deployment/contributor guides, changelog, design notes, security checklist and this report reconciled with the supported runtime and verification scope. |

## Test and Live Results

| Check | Result |
| --- | --- |
| Worker/service/integration tests | 109 passed |
| Repository tests | 5 passed |
| Local desktop/tablet/mobile browser tests | 32 passed |
| Deployed-UI browser suite, isolated fixtures | 32 passed after routing deployment |
| Full root npm run verify | 146 tests passed; build, types, metadata and packaging passed |
| Root/frontend npm audits | Zero known vulnerabilities |
| GitHub CI and Cloudflare connected build | Both passed |
| Public metadata/assets/headers/404/redirect verification | Passed |
| Real provider smoke | 5 representatives; state senate, state house, U.S. House and U.S. Senate each returned 5 bills and verified boundary geometry |
| Real browser lookup without interception | Passed at 1440 and 390 widths using loosely formatted city input; profiles, bills and district polygons present |
| Additional mobile street-map check | 6 real street tiles loaded; no street-map error |
| Brand/icon artifact comparison | All four public files byte-identical to source |
| Whitespace/local Markdown links | Passed |

The opt-in real-provider checks consume actual provider quota. They establish the observed Detroit sample and credentialed provider paths, not every location, all provider records or sustained production capacity. Default browser tests intercept APIs only inside the test browser; they never install fixture responses in the Worker.

## Explicit Verification Limits

- Full DNS record inventory and encrypted-vs-plaintext runtime binding types could not be inspected because the Cloudflare connector lacks the required read scopes. Real provider success establishes validity/use, not storage type. Deployment preserves existing dashboard values; credentials must remain Worker Secrets.
- Account MFA, registrar controls, account-level log retention, WAF/abuse rules and recovery procedures require operator-level verification. No account settings were silently changed.
- Search Console indexing, real-user Core Web Vitals, AI citations/rankings, arbitrary spelling correction and high-volume provider capacity are not established by this test run.
- This is an application verification pass, not a guarantee against every security vulnerability or an independent penetration test.

## Reproduce and Inspect Evidence

Run npm run verify, npm audit and npm --prefix frontend audit. For an operated origin with configured keys, run node scripts/verify-release.mjs https://my-rep.app, npm run test:providers -- https://my-rep.app and npm run test:live-browser -- https://my-rep.app. The BASE_URL browser suite is a separate fixture-based deployed-UI check, not proof of live providers.

Ignored local evidence includes output/canonical-final-verify.log, output/canonical-audit-root.json, output/canonical-audit-frontend.json, output/verification-my-rep.app.json, output/canonical-host-check.json, output/public-brand-assets.json, output/final-live-providers.log, output/live-browser.json, output/live-map-loaded-mobile.png and downloaded CI artifacts in output/github-f17234a/. CI publishes its own evidence artifact. Reports, fixtures, keys and private configuration are not website assets.
