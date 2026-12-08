# District Workspace Design QA

## Selected Direction

Product Design option 2 is preserved: search/profile sidebar, large district map, identity/contact region, and bill list. IBM Plex Sans, teal selection/boundary styling, and light gray surfaces remain. The original reference was `exec-72f9a187-6bce-42f3-87f6-fd14c2f0607c.png` (1487 x 1058). No mobile reference was supplied; narrow layouts are responsive adaptations.

## Cloudflare Verification

December 7, 2026: local native Worker browser checks passed at 1440, 768, 390, and 320 pixels. Search CTA stayed above the fold, with no document overflow. Duplicate submission generated one request; a mocked outage exposed an actionable error and re-enabled submission. Refresh cleared search. Five public pages rendered meaningful content with JavaScript disabled. Unknown pages returned a real 404. The sample switched from Alex Morgan to Jordan Ellis. No JavaScript, hydration, or detected CSP errors.

Screenshots: ignored `output/production-home-{1440,768,390,320}.png`. Reproducible script: `scripts/check-production-ui.js`. This checks UI behavior, not upstream credential validity. [Release evidence](../RELEASE_VERIFICATION.md) records public deployment checks separately.

## Earlier Python Verification

The retained Python alternative previously passed live-provider desktop/mobile checks, district overlay, contact/bill dialogs, source links, and error recovery. Its older `output/live-*.png` captures and scripts are not proof of the Cloudflare runtime. Docker execution remains unverified because the local daemon was unavailable.

## Limitations

Provider coverage and boundary vintage remain explicit. Federal profiles appear only when supplied by OpenStates; no name-based guessing. Sample people/bills are labeled and excluded from search indexing. Public hosting, secrets, and real provider requests must be verified independently of mocked and visual tests.
