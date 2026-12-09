# My Rep Release Verification

## December 9 Correction In Progress

The owner subsequently requested disabling the public workers.dev address. Source configuration now sets workers_dev and preview_urls to false while preserving the my-rep.app custom-domain route. Public verification of this deployment is pending; the two-origin results below are historical, not the intended current configuration.

The owner has now configured runtime credentials: both public origins report `lookup_configured: true`. This confirms presence, not validity. Actual lookup exposed an application defect: native Worker fetch was stored unbound and called as a service method. The prior arrow-function HTTP mocks did not detect that invalid receiver. A new native workerd data-URL test reproduced the failure before the fix and passed after binding fetch to globalThis.

The correction also normalizes loosely formatted location input, distinguishes sanitized network/JSON errors, and preserves dashboard variables during connected deployment. Local verification and real-provider publication evidence are being collected; the historical fixture-only release below is not evidence of successful live lookup. The opt-in `test:live-browser` command now checks real desktop/mobile lookup without API interception.

## Historical December 8 Verification

Verified December 8, 2026 (public checks at 2026-12-09 03:56 UTC). The sections below describe that release only; its deferred-activation status is superseded by the December 9 correction above.

## Status

The Cloudflare-only My Rep application and repository corrections are committed, pushed, deployed through the Git-connected Cloudflare build, and verified. Both https://my-rep.app and https://my-rep.wpimedia.workers.dev serve the corrected release. The missing-assets connected-build failure is resolved; its new build and GitHub CI both passed.

**Live provider lookup is not activated yet.** As explicitly requested, the owner will configure OPEN_API_KEY and CONGRESS_API_KEY as Worker Secrets after application delivery. No keys were uploaded or requested. Production currently reports `lookup_configured: false` and returns an actionable 503 for a valid search. The site does not substitute fictional results. Real-provider success, credential validity, coverage and workload capacity are not claimed.

## Provenance

| Evidence | Verified value |
| --- | --- |
| Application/build correction commit | `8f18a9bc2af807ea492c7ac949d4de10cf4d053c` |
| Earlier UI/security/cleanup commit | `31da6b2647046d2065279b41aaeb7916ef32594e` |
| Cloudflare connected build | `a9e82a01-a322-4643-98d6-457a84eb6ed5`, success |
| Cloudflare version | `b8c15d48-2fa8-450c-8f65-a2392ab09146` |
| Public build time | `2026-12-09T03:53:13.665Z` |
| Public source-tree SHA-256 | `eefcc13f4773f8b402318980197842348528de8427dc51f5b0ecbfcb8337fa32` |
| Public build worktree | Clean |
| GitHub CI | [48224108415: passed](https://github.com/wpimedia1/who-represents-me/actions/runs/48224108415) |
| Independent artifact comparison | Both public manifests match the source commit/hash in downloaded Linux CI evidence |
| Branding asset comparison | Both public social-card files match the reviewed local image bytes |
| Restore branch, pushed | `restore/pre-production-cleanup-2026-12-07` at `5908a33d7bb785634051d8450166328a8a6ae98c` |

[Public manifest](https://my-rep.app/build-info.json) and [application commit](https://github.com/wpimedia1/who-represents-me/commit/8f18a9bc2af807ea492c7ac949d4de10cf4d053c).

This report is an evidence-only change following that source commit. A later report-only commit or rebuild can have a newer commit/version/build timestamp without changing application source. The hash excludes this report and ignored/private/generated files; Linux CI and Cloudflare hashes were compared directly. Raw source-file bytes can differ across Windows/Linux line endings. This is reproducible provenance, not a signed third-party security attestation.

## Deployment Failure and Correction

The failed connected-build log showed dependency installation followed directly by `npx wrangler deploy`, with no generated `frontend/dist/client`. Prior manual deployment success did not test this fresh-checkout path.

The committed Wrangler hook now runs `npm run build:assets`: install locked frontend dependencies, compile React/Vite, prerender pages, and generate security metadata before packaging. It does not invoke Wrangler recursively. Type generation is separate; putting it inside the hook caused recursion during local verification and was corrected before the fix was pushed.

Generated output was moved aside, not deleted, and direct packaging passed. GitHub CI repeats this fresh-checkout packaging check before the complete suite. The actual Cloudflare connected build then succeeded using its existing deploy command. No dashboard command change, billing change, token expansion or browser interaction was required for the successful release.

The prior local npm ENOTEMPTY problem was resolved by reinstalling the frontend dependencies. The earlier approval-service limitation is no longer blocking publication. Neither remains a reason for an unfinished release.

## Request Coverage

| Request | Implementation and verification |
| --- | --- |
| Exact name and domain | My Rep in visible UI, titles, OG identity, WebSite schema, social image and current guides; canonical https://my-rep.app. Assertions test the actual name. Valid GitHub repository identifiers remain unchanged. |
| Chosen professional district UI | Map-first search/profile workspace preserved; sourced district outlines, office contacts and bills. Shared DistrictMap is independent of fictional demo profiles. |
| Repository housekeeping | Removed Flask/Streamlit, Python requirements/tests, Docker/Compose and the static Sites adapter. Earlier implementations remain in Git history, not competing runtime paths. All retained public assets have callers. |
| Codespaces and open-source use | Node 22/Workers on port 8787; contributors use their own account, domain and keys; no account ID embedded in config. Current README, contributing/deployment guides and changelog describe the same architecture. |
| Unused parent dependency | Removed frontend parent-package dependency and orphan lock entries; regression test prevents recurrence. |
| API-key transport | Congress retains provider-compatible outbound api_key query auth; OpenStates retains X-Api-Key. Mocked HTTP tests assert both. Query-key logging exposure is documented. No Google API is used, so x-goog-api-key is N/A. |
| Federal matching and missing data | Authoritative identifiers only; no fuzzy federal resolution, fabricated districts, records or live-data demo fallback. |
| Missing district label | District unavailable rather than invented Statewide; legitimate U.S. Senate statewide representation retained. |
| State resilience | Duplicate-submit lock, refresh during lookup, stale-detail cancellation, partial failure and explicit retry tested. Refresh clears the search rather than retaining private input. |
| Mobile | Successful data-heavy flows at 1440, 768, 390 and 320 pixels; long names/bills wrap; card and page overflow asserted. |
| Errors | Actionable known errors, sanitized internal errors, no leaked provider keys/URLs. Maps can remain available during a bill outage with an explicit error/retry. |
| Injection/access/security | Input/coordinate/identifier validation, bounded request/upstream/cache sizes, React escaping, validated external links, strict headers, rate/geocoder limits and secret-safe logging. See SECURITY_CHECKLIST.md. |
| Login/logout/password reset | N/A: there is no account, password, session or saved-user-record subsystem. The read-only public API is intentionally public; origin checks are not authentication. |
| Successful lookup tests | Worker lookup/details integration with mocked external HTTP; deployed UI success flows with browser-only fixtures. These are not represented as live upstream success. |
| Restore and history | Restore checkpoint/branch pushed before cleanup. Private ignored settings preserved. No force-push/history rewrite. The earlier vc backup deletion remains recorded in Git history. |

The earlier Streamlit-canonical/linkage plan was superseded by the user's later full frontend rebuild and Cloudflare-only deployment choice. It is not retained as a second application.

## Ten Deployment Checks

| Check | Verified deployed behavior |
| --- | --- |
| Custom 404 | Branded page with actual HTTP 404; unknown API routes return JSON 404. |
| CTA above fold | Lookup input and submit visible at all four tested widths. |
| Meta title per page | Distinct prerendered titles ending in My Rep. |
| Meta description per page | Page-specific descriptions in static HTML. |
| Open Graph image | Reviewed My Rep social card; public bytes matched. |
| Favicon set | SVG, PNG and Apple touch icon built and referenced. |
| robots.txt | Search rules, API exclusions and named training-crawler restrictions; not access control. |
| sitemap.xml | Five canonical information pages; demo/API excluded. |
| Image alt text | Static image tags checked; UI images retain alt text. |
| Loading states | Lookup/details pending states, duplicate-submit and recovery tested. |

The demo is explicitly labeled and noindex, not an unfinished API or fallback. No speculative mass-generated location pages or ranking guarantees were added.

## Test Results

| Check | Result |
| --- | --- |
| Worker/service/integration tests in workerd | 84 passed |
| Repository integrity/build-contract tests | 5 passed |
| Local Playwright, four widths | 28 passed |
| Complete suite | **117 passed** |
| Production-origin Playwright, browser-only fixtures | **28 passed** |
| Fresh-checkout direct packaging, local and Linux CI | Passed |
| Production build, TypeScript, metadata verification, packaging dry run | Passed |
| Root/frontend dependency audits | Zero known vulnerabilities |
| GitHub CI for application commit | Passed, including fresh packaging, full suite and audits |
| Cloudflare Git-connected build | Passed and published the verified source commit |
| Both public origins: metadata/assets/headers/404/API checks | Passed |
| Git whitespace and Markdown local-link checks | Passed |
| Earlier known local key scan of public text candidates | Two values checked, zero matches; values not printed |

Browser fixture tests run in isolated headless Chromium and do not control the owner's browser. Browser-only upstream interception never modifies the deployed Worker or installs fake production responses. Street tiles are blocked in those tests to avoid depending on a third-party server; the explicit tile-error state and supplied district polygon remain testable.

## Evidence and Operator Steps

Ignored local evidence includes `output/fresh-checkout-build.log`, `output/final-verification.log`, `output/browser-results-local.json`, `output/browser-results-production.json`, `output/browser-production.log`, public-origin verification JSON files, `output/production-api-check.json`, and downloaded CI evidence in `output/github-8f18a9b/`. GitHub CI publishes its verification artifacts. None are website assets.

Reproduce source checks with `npm run verify` and both npm audits. Reproduce public checks with `node scripts/verify-release.mjs https://my-rep.app`; use BASE_URL with `npm run test:browser` for the separate fixture-based browser run.

After the owner adds Worker Secrets, run `npm run test:providers -- https://my-rep.app` and verify a real browser lookup. That intentionally deferred activation is the remaining operational step; no claim of successful credentialed production lookup is made.

Account MFA, registrar protection, account-level log retention, edge abuse rules and real-provider capacity require operator verification as documented in SECURITY_CHECKLIST.md. The CLI's inability to read Builds settings did not prevent the corrected connected build: its success, deployed version, public source identity and independent CI evidence were verified through separate interfaces.
