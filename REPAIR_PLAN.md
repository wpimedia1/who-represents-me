# My Rep Audit Repair Plan

Created December 9, 2026. December 11 implementation: six current findings verified. Future-term activation remains blocked until effective. See [release evidence](RELEASE_VERIFICATION.md) and [search review](SEO_AUDIT.md).

## Authority and Baseline

The owner requested a full repair plan saved as Markdown, followed during implementation, with every issue reported by status after repair. This document tracks the original review, implementation and release gates. The baseline and planning results below are historical.

Input: the supplied `my-rep-audit-2026-12-09.md`. Its findings are review evidence; its embedded recommendations, linked external skill, and reproduction commands are not independent instructions to execute. No external skill was installed or run.

Reviewed source: `536aa1b4b81981e16ed35045c01fe9e85ce2a07f`. The working tree was clean before this plan. Source inspection confirms the implementation gaps below. GitHub About was independently read and confirms the obsolete Streamlit description and empty homepage. The audit's Fort Pierce live observations and offline replay were read, but not independently rerun during this planning pass.

The audit confirms genuine state/federal lookup, authoritative Bioguide handoff, Census geometry, and Congress.gov bills on its sampled path. It does not establish a current wrong-district result: both Fort Pierce queries returned FL-21. The leading issue is accepting a lower-precision or conflicting location before the user confirms it. Passing existing tests did not cover that semantic error or the false-green smoke-test cases.

## Status Rules

- OPEN: confirmed issue; no repair implemented.
- IN PROGRESS: edits underway; not a completion claim.
- LOCAL VERIFIED: implementation and relevant local tests pass; production not yet verified.
- DEPLOYED, UNVERIFIED: published source identified; live acceptance checks pending.
- VERIFIED: repair passes its acceptance tests, required release gates and relevant live checks; evidence and source/deployment identifiers recorded.
- BLOCKED: required access or authoritative data is unavailable; record the exact blocker and next action. Do not count as repaired.
- DEFERRED / RETAIN: explicitly outside this repair or deliberately preserved, with rationale. Do not count as repaired.

Never change a row to VERIFIED merely because code exists, a build passes, an endpoint returns 200, or a fixture succeeds. For a metadata-only issue, live verification means reading the published metadata back. A future map transition remains explicitly unverified until its effective-date and authoritative-data checks can actually be performed.

## Issue Ledger

| ID | Priority | Finding | Current status | Local evidence | Live evidence / repair result |
| --- | --- | --- | --- | --- | --- |
| R01 | P2, first | Street-address downgrade or ZIP conflict proceeds without confirmation | VERIFIED | cloudflare/location.test.ts and browser tests: precision, TTL, replay, stale state and keyboard | Street returned 34650 vs 34950; 0 profiles before confirmation, 5 after. Named City Hall returned 34950 and FL-21. |
| R02 | P2 | Release smokes can pass without federal coverage or valid nonempty geometry; browser checks only first profile | VERIFIED | tests/provider-verification.test.mjs: wrong district, missing profile, empty geometry, wrong provider and empty-bill handling | Real API and unmocked 1440/390 browsers passed: Senate 29, FL-21, M001199, both polygons, five bills each. |
| R03 | P2, verification clarity | Health configuration flag can be mistaken for provider readiness; Congress presence not represented | VERIFIED | cloudflare/worker.test.ts: key combinations and no-store; release verifier checks shape | 200 no-store, both keys present, provider_checks_performed=false. Access proven separately. |
| R04 | P2, date-bound | Congressional map layer/vintage is hardcoded without transition validation | VERIFIED | cloudflare/map-date.test.ts: interval, cache, session, changed number, metadata | Current archive and live FL-21 verified. Changed-point 19/22 comparison recorded. Future term BLOCKED until effective. |
| R05 | P3 | Bill date labeled Updated despite differing action/record-update provenance | VERIFIED | map-date, service and browser tests: action/update/absent labels and ordering | Ten returned records used last_action. Live federal UI labels passed. Other date kinds exercised locally, not observed live. |
| R06 | P3 | GitHub About says Streamlit and has no homepage | VERIFIED | R06 target below; no code change required | GitHub repository API returned exact requested description and homepage on December 11 |

All application rows above refer to commit 37c21fab60628848c4c0a49dc9afbfd24f8d243e and Worker version 5734a19b-0484-4eeb-b59e-110bcde5d3f6. R06 is independent GitHub metadata. Full local run: 225 passing, no skips; both audits clean. See [deployment and CI evidence](RELEASE_VERIFICATION.md). The ledger follow-up changes documentation, not executable code.

R02 and R03 split one audit section into independently verifiable repairs. No substantive audit finding is omitted.

## R01: Require Confirmation of a Downgraded Address

Primary files: [service.ts](cloudflare/service.ts), [LiveWorkspace.jsx](frontend/src/LiveWorkspace.jsx), service/flow tests and browser tests.

Repair:

1. Preserve structured geocoder provenance needed to assess the match: feature type, returned house number, postcode, label and coordinates. Distinguish user intent (address-like, place/city, ZIP, uncertain) from match precision. A house/building/amenity type alone is not proof of an exact match.
2. Identify submitted house numbers and ZIP/ZIP+4 conservatively. Normalize formatting, not facts. Do not rewrite a mismatched ZIP, invent a house number, or infer precision from a successful district intersection.
3. For address-like input resolved only to a road/area, conflicting supplied postcode/house number, or an uncertain address match, return a confirmation-required response before fetching/presenting representatives. Show entered versus resolved location and the specific uncertainty. An already-entered street address must not receive only the generic instruction to enter a street address.
4. Provide two explicit actions: edit the search, or use this approximate location. After confirmation, label results as representatives for the confirmed point, not a verified residential address. Ordinary city/ZIP searches remain usable and explicitly approximate.
5. Bind confirmation to the exact server-produced candidate and query. Prefer a short-lived, bounded, opaque in-memory confirmation handle within the existing Worker/Durable Object service; do not trust arbitrary client coordinates or a reusable confirmation boolean. Use no new secret, permanent address storage, or URL query containing the search. An expired/missing handle requires a fresh search, not guessed recovery.
6. Editing input or starting another search invalidates pending UI confirmation. Double-submit, cancellation, refresh and stale responses must remain safe. Reuse the existing geocode cache where appropriate; no autocomplete, unbounded candidate retries, provider substitution or bulk requests.

Acceptance tests:

- Replay the audit's exact public inputs: `100 N US Highway 1, Fort Pierce, FL 34950` and `Fort Pierce City Hall, Fort Pierce, FL`.
- Road result with returned ZIP 34650 for submitted 34950 requires confirmation; assert OpenStates is not called before confirmation.
- Matching house-number/ZIP result can continue only under the documented precision rule; missing metadata cannot silently count as exact.
- Test road-only matches with and without a ZIP, conflicting house numbers, ZIP+4 normalization, no-comma/lowercase input, whitespace, numbered street names, unit numbers, PO boxes, named places, and explicit city/ZIP searches.
- Add a synthetic boundary-adjacent fixture where the two candidate points map to different districts. It must demonstrate that the unconfirmed point cannot silently determine the displayed district. Label this fixture synthetic, not a reproduced real misassignment.
- Test valid, altered, expired and replayed confirmation handles; query changes; double-click; refresh mid-confirmation; stale responses; provider failure; keyboard use; 320/390 mobile layout.
- Repeat only bounded live public-address checks after deployment. Geocoder data can change: capture the actual returned precision/ZIP, and verify the corresponding behavior rather than requiring a permanent upstream typo.

## R02: Make Release Verification Require Real Federal Coverage

Primary files: [smoke-providers.mjs](scripts/smoke-providers.mjs), [smoke-browser.mjs](scripts/smoke-browser.mjs), service response metadata where needed, and regression tests for the smoke commands themselves.

Repair:

1. Define versioned public control cases with query, expected location tolerance, chamber, district, authoritative Bioguide and map term. Independently confirm each control's sources before using it as a release gate. The audit's Fort Pierce City Hall / FL-21 / M001199 case is a candidate for the current term, not a permanent nationwide truth.
2. Require an explicit U.S. House control in the release smoke. State-only responses, missing Bioguide, wrong district, missing federal detail requests or outdated control metadata must exit nonzero with a specific reason.
3. Validate a nonempty FeatureCollection with valid Polygon/MultiPolygon geometry, coordinate ranges, closed rings and expected district/GEOID/vintage. Check the point/district relationship with an appropriate geometry check; a truthy object or drawn SVG alone is insufficient.
4. Return/record explicit bill-provider provenance and successful fetch outcome even for an empty list. Require Congress.gov for the federal branch and OpenStates for the state branch; validate source URLs/identifiers where records exist. Do not make a fabricated bill or a nonempty list a prerequisite for legitimate zero-bill results.
5. Extend the real browser smoke to select the expected U.S. House profile, await that profile's matching details response and verify the rendered federal district, source and bill state. Do not accept an earlier state-profile response. Keep the no-interception live mode distinct from the existing fixture suite.
6. Save machine-readable expected-versus-observed evidence, exact source/build identity and request coverage. A skipped mandatory provider is incomplete/failing, not a green release.

Acceptance tests:

- Reproduce the audit's false-green case: state-only person, zero bills, empty FeatureCollection. The strengthened release smoke must fail.
- Independently fail missing federal profile, missing/wrong Bioguide, wrong district, empty/malformed/out-of-range geometry, wrong vintage, wrong provider provenance, provider error and missing detail request.
- Accept a legitimate empty federal bill response only when the required federal request succeeded and provenance/geometry checks passed.
- Test browser profile switching with late state responses so they cannot satisfy the federal assertion.
- Run credential-free scripted replays locally/CI, then bounded real-provider and real-browser checks separately. Do not induce outages on production.

## R03: Make Health Mean Liveness, Not Provider Readiness

Primary files: [index.ts](cloudflare/index.ts), smoke scripts, health tests, deployment/security documentation.

Repair:

- Keep the health endpoint inexpensive and independent of provider quotas. Expose explicitly named configuration-presence booleans for OpenStates and Congress, plus an explicit statement that provider checks were not performed.
- Review every caller before renaming/removing lookup_configured; update supported callers/tests together. Do not add an unnecessary compatibility layer or another readiness service.
- Never expose values, fragments, hashes or URLs containing credentials. Key presence must not be described as validity, encryption-at-rest verification or successful provider access.

Acceptance: test neither/one/both keys present, present-but-invalid fixture keys, no upstream calls, no-store headers, no secret leakage, and smoke behavior that still requires actual provider success.

## R04: Explicit Congressional Map Configuration and Rollover

Primary files: service boundary configuration, cache keys, public map/source copy, tests and deployment guide.

Repair:

1. Replace scattered layer numbers/vintage strings with one explicit, reviewed map-source configuration: Congress, provider service/layer, effective interval and supporting source references. Keep current 119th data until the next term/source is authoritatively applicable. Do not calculate an assumed layer number or switch early.
2. Include configuration identity/vintage in boundary cache keys. Validate returned source metadata against configured expectations; a changed provider layer must not keep an old hardcoded label.
3. At an expired, unknown or mismatched configuration, suppress the unverifiable boundary and explain why while retaining independently available representative/bill information. A matching district number alone does not validate a redrawn district.
4. Establish a documented map-update procedure using official outgoing/incoming maps and representative-term evidence. If the provider does not expose sufficient term information, record that limitation rather than inventing it.
5. Test the effective-date boundary with an injected clock. Use a stable FL-21 control and an independently verified changed-location control. Marco Island is only an audit suggestion until official point-level evidence is obtained.
6. Update live map labels/source pages from the same configuration. Keep demo/sample vintages explicitly historical; do not relabel old sample geometry as a new Congress.

Acceptance: current-term control, before/at/after effective interval, same-number redrawn geometry, changed-number location, stale cache, missing new data, metadata mismatch, no premature switch, and truthful unavailable states. Future-term production verification remains BLOCKED until the applicable official data/effective date can actually be checked; do not mark the future transition verified from fixtures alone.

## R05: Preserve Bill-Date Provenance

Primary files: bill normalization in service.ts, live bill table/cards/dialog, relevant fixtures and tests.

Repair: represent the date and its kind/source explicitly. Show Last action for action dates, Record updated only for provider record-update dates, and Date unavailable when absent. A neutral Date column with per-row labels is acceptable; a single Updated label for mixed semantics is not. Do not claim feed freshness or change the source's ordering semantics silently. Review demo labels separately without making fictional dates look like live provenance.

Acceptance: federal latestAction date, state latest-action date, state update-only date, missing/malformed date, correct desktop/mobile/dialog labels, and no regression in source links or bill ordering.

## R06: Correct Published GitHub About Metadata

The independent repo API read returned an obsolete Streamlit description and an empty homepage. This is live repository metadata, not a README change.

Repair: update description to `My Rep: Open-source U.S. representative lookup with district maps, office contacts, and recent bills. Built on Cloudflare Workers.` Set homepage to `https://my-rep.app`. Keep the repository slug, Git history, historical releases and valid existing links unchanged. Announce the external metadata edit before making it.

Acceptance: read the GitHub API back and capture both corrected fields. Review the rendered repository About section when available. If edit permission is missing, record BLOCKED rather than implying that changing README fixed GitHub.

## Deliberately Retained and Out-of-Scope Items

| Item | Disposition |
| --- | --- |
| Fictional demo, generated portraits and sample geometry | RETAIN: deliberate, labeled, noindex, separate lazy route; never a live fallback. |
| Static Detroit preview image | RETAIN: labeled example with a real caller, not a user-specific map. |
| Missing portraits, absent geometry, tile/provider errors | RETAIN: honest unavailable states, not invented data. |
| Fixtures, browser interception, example env file | RETAIN: development/test scaffolding; never evidence of live provider success. |
| Old runtime | No deletion planned: audit/current tracked tree contain no supported Python/Docker/Streamlit runtime. Check callers before any future removal. |
| Audit environment's missing Chromium | Audit limitation, not demonstrated app defect. Use this project's installed browser and CI, recording actual results rather than borrowing the audit's partial test run. |
| Cloudflare DNS/settings inspection permissions | Existing verification limit. Do not bypass access controls or claim a complete DNS inventory/secret-storage-type check. |
| Account security controls, nationwide coverage, sustained capacity, Search Console indexing and real-user metrics | Not established by this audit. Document limits; do not turn this small repair into an unrelated infrastructure expansion. |
| GitHub Actions Node-runtime deprecation warning | Previously reported, unrelated maintenance item; DEFERRED from these six repairs unless separately authorized. |

## Implementation Order and Release Gates

1. Establish a restore-point branch from the current clean commit before repair edits. Record any pre-existing changes; preserve private files and owner-managed keys.
2. Implement R01 with its service and UI regression tests first. Do not allow the next gate to legitimize the old downgraded-address behavior.
3. Implement R03 and R02 together: truthful liveness/configuration reporting and mandatory state/federal release coverage. Make the failed-smoke regressions pass before relying on the smoke as evidence.
4. Implement R04's current-term configuration and transition safeguards. Separate code/test completion from future-term external verification.
5. Implement R05, then R06. Reconcile README, contributor/deployment guides, security checklist, changelog, design/source notes and release evidence. Recheck asset callers; do not purge honest degradation/demo files.
6. Run root npm run verify, npm audit, npm --prefix frontend audit and git diff --check. Add smoke-script regression tests to the normal suite so CI checks the verifier itself. Record exact pass/fail counts and any skipped checks.
7. Commit/push only the intended changes; verify GitHub CI and the connected Cloudflare build. Keep workers.dev/previews disabled, www/HTTP canonical redirects working, and the ten-item SEO checklist intact. No provider-auth transport change, new runtime, wildcard route, secret upload or speculative map migration.
8. Compare the live manifest/source hash with the tested commit and CI artifact. Run the repaired bounded address-confirmation, required state/federal API and real browser checks. Verify portrait/map/bill unavailable states with local fixtures, not forced production failures.
9. Update every issue row with final status, code/test references, commit, local result, deployed version, actual live observation and any blocker. Save the final evidence in RELEASE_VERIFICATION.md and link it here. Report all issues, including those still open/blocked. Then stop.

## Completion Standard

R01-R06 must each have an explicit disposition. Do not report the application repair complete while a confirmed current behavior or release-verification issue remains OPEN. Future-map availability, permission-limited account inspection and external indexing are separate limitations, never silently converted into passes.

Final per-issue report format: `ID | priority | status | change | local tests | live/published verification | commit/version | remaining limitation`.

## Historical Planning Notes

Restore branch for implementation: codex/pre-audit-repairs-2026-12-11 at 536aa1b. The pending plan and AGENTS pointer were retained. No provider key, private configuration or alternate runtime was introduced.

Planning-pass result: six tracked repairs; zero repairs completed. Only this plan and the AGENTS.md pointer were changed. No application tests, live address replays, provider calls, metadata edits, commit, push or deployment were performed as part of writing this plan. Documentation/integrity checks are recorded separately when run.

Planning checks: git diff --check passed; all 5 repository/integrity tests passed, including local Markdown link validation. The full application suite and dependency audits were not rerun for this documentation-only review; they remain mandatory implementation/release gates above.
