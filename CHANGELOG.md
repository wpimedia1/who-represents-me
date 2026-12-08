# Change History

## 2026-12-07: Cloudflare-Only My Rep Release

- Corrected My Rep branding across UI, titles/descriptions, Open Graph, structured data, social image, README and current instructions. Added explicit naming assertions; previous existence/uniqueness checks missed the mismatch.
- Replaced the raw-source blank deployment with built, prerendered React assets and native Workers API routes. Preserved Congress query authentication and OpenStates header authentication.
- Removed obsolete Flask/Streamlit implementations, Python requirements/tests, Docker/Compose, Sites adapter/packaging, and Python-port verification scripts. Prior versions remain in Git history.
- Updated Codespaces to Node/Workers and removed the unused parent-package dependency. Added clear contributor/fork setup using contributors' own keys and accounts.
- Separated the shared district map from the labeled demo. Corrected the missing-district Statewide substitution.
- Added upstream-response/cache size budgets, complete Worker lookup/details integration coverage, and desktop/mobile browser success, failure, loading, refresh, cancellation, escaping, and retry coverage.
- Added CI, current release evidence, and explicit separation between fixture verification and real-provider checks. Production keys remain owner-managed and are intentionally configured after application delivery.

## Earlier Work

Commit 16ece84 introduced the earlier React/Python implementation. Checkpoint 5908a33 preserved the intermediate Cloudflare implementation before cleanup; it was not a completed release. Earlier completion claims did not establish branding consistency or successful production lookup and are superseded by the current verification report. The vc backup deletion is recorded in e26a101. No history was rewritten to hide these changes.
