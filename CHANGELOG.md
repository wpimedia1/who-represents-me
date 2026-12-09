# Change History

## 2026-12-09: Native Fetch and Location Input

- Disabled the public workers.dev address at the owner's request; my-rep.app remains the only maintained public address. Preview URLs remain disabled. Added deployment-configuration assertions to prevent accidental re-enabling.
- Added an exact www redirect alias, canonical HTTPS/path normalization with query preservation, unknown-host rejection and regression tests for redirect loops, authority injection and noncanonical API POSTs. No wildcard route is introduced.
- Fixed the Worker native fetch receiver: storing unbound fetch as a service method prevented real outbound calls even though arrow-function HTTP mocks passed. A native workerd data-URL regression reproduced the failure before the fix and passes with fetch bound to globalThis.
- Normalize Unicode, repeated whitespace and commas before geocoding. Accept city/state and ZIP queries without requiring exact street formatting; never guess a different representative or district from a fuzzy name match.
- Separate sanitized network, timeout, invalid-response and no-location errors. Add native-runtime, normalization and desktop/mobile input tests; live provider validation remains a separate release gate.
- Set Wrangler keep_vars in source so connected deploys preserve dashboard variables even without the CLI flag. Provider credentials still belong in encrypted runtime Worker Secrets, not build variables or plaintext source.

## 2026-12-08: Fresh-Checkout Deployment Build

- Fixed the connected Cloudflare build failure: its deploy-only command had no generated assets. Added a nonrecursive Wrangler custom build command so direct deployment generates frontend assets and security metadata before packaging, without relying on cached output or a dashboard build command. Type generation is separate from the asset-build hook.
- Added a repository regression check for this deployment contract. See the release report for verification and publication status.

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
