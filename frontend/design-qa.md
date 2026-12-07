# District Workspace Design QA

## Result

Selected option 2 is implemented as a live API-backed site, with a separate labeled demo. Local production build and live browser checks pass. Public hosting has not been configured or deployed; container execution remains unverified because the local Docker daemon is not running.

## Visual Evidence

- Reference: selected Product Design option 2, `exec-72f9a187-6bce-42f3-87f6-fd14c2f0607c.png`, 1487 x 1058.
- Live desktop: `output/live-desktop.png`, 1440 x 1024 viewport, full-page capture. Detroit lookup with real Erika Geiss profile, real Census outline, office contacts, and five provider bills.
- Mobile: `output/live-320.png`, `output/live-390.png`, and `output/live-768.png`, viewport height 844. The reference has no mobile variant; these are responsive adaptations.
- Reference and live screenshots were opened together for visual comparison. Screenshots are local ignored test artifacts, not production dependencies.

## Fidelity and Corrections

The search/profile rail, large district map, adjacent identity/contact section, and bill list preserve the chosen composition. IBM Plex Sans, teal selections and boundaries, light gray surfaces, and restrained status accents retain the visual direction. Real records replace fictional mock content on the default route. Five representatives and longer bill titles naturally make the live page taller than the three-row reference.

Corrections during verification: working attributed tile provider; mobile document overflow; readable supporting text; missing favicon; explicit missing-photo presentation; stacked long-title bill entries on phones; wrapping status text; matching state-prefixed federal district IDs to Census numbers; and whole-state geometry for U.S. senators. No fabricated district shapes or unsupported contact details are shown.

## Functional Checks

`scripts/check-live-ui.js` checks real lookup, district overlay, five bills, bill-source dialog, Escape dismissal, 320/390/768 responsive widths, private-location clearing on refresh, and recovery after a mocked provider error. The demo script separately checks chamber geometry changes, map fit/visibility, contact dialogs, supported cities, and unsupported searches.

All 58 Python tests pass, covering provider transport, secret-safe errors, validation, caching, rate limits, partial failures, district matching, statewide boundaries, and legacy behavior. The production build and four static-worker tests pass. Live checks also confirmed five Congress.gov bills and real Census geometry for both U.S. House and U.S. Senate selections. Duplicate submission sends only one lookup request. Browser results do not certify upstream coverage for every U.S. address.

## Release Constraints

Provider availability, coverage, and boundary vintage must remain visible. Congress.gov can time out independently of state data. Review map/geocoder capacity, production secrets, HTTPS, edge limits, and logging before launch. The generated Docker/source deployment files do not themselves publish the site.
