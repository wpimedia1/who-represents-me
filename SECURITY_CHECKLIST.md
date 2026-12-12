# My Rep Security Checklist

This is the release/operations checklist for the single Cloudflare Workers application. Checked source behavior is not a claim that every account-level control has been configured.

## Secrets and Transport

- Use your own OPEN_API_KEY and CONGRESS_API_KEY as Worker Secrets, or ignored .dev.vars for local development. Never VITE_* variables, source, screenshots, issue text, or build output.
- OpenStates sends X-Api-Key. Congress.gov intentionally sends api_key in the outbound query for compatibility. Do not migrate transport without endpoint verification.
- Redact query credentials in outbound proxies/tracing; inbound access logs do not normally contain those outbound requests. Disable address/request-body logging.
- Automatic invocation logs/traces are disabled. Explicit logs contain only route category, status and duration. Review other account-level logging and retention independently.
- Rotate exposed keys and review Git history if an actual disclosure occurs. The template contains placeholders only.

## Requests and Rendering

- Validate location length, coordinate ranges, record shapes and authoritative identifiers. Do not fuzzy-match federal officials or invent missing districts/records.
- Render user/provider text through React escaping; no untrusted HTML/map tooltip injection. Only HTTPS source links and validated phone/email links.
- Enforce JSON-only API POST, same-origin browser use, 4096-byte actual body limits, fixed provider hosts and timeouts. Reject credential-bearing redirects.
- Bound provider responses (4 MiB), cache serialized payload (8 MiB), entries (256), and TTL. Do not cache upstream errors. These byte budgets are not a precise measurement of total JavaScript heap overhead.
- Confirm deployed HTTPS, HSTS, CSP, no-sniff and framing protection. API responses must remain no-store; HTML no-transform prevents injected analytics without broadening CSP.
- Keep workers.dev and preview URLs disabled for this deployment. Redirect the exact www alias to the canonical HTTPS origin; reject unrecognized hosts and noncanonical API POSTs. Test query preservation and redirect authority injection. Do not mistake noindex for disabling an address, or a sampled DNS lookup for a complete zone inventory.
- No user accounts, saved records, passwords or reset tokens exist. Login/logout/reset tests are N/A. Add genuine session invalidation, expiring one-use reset tokens and authorization tests if accounts are introduced.
- The API is intentionally public/read-only; browser origin checks are not authentication or a complete bot-abuse defense.

## State and Capacity

- Reject missing, altered, expired and replayed confirmation codes. Confirm before sending uncertain matches to OpenStates. Bind the single use to the normalized query and server point, not coordinates supplied with the confirmation. Maximum 128 pending entries, five minutes, memory only; eviction requires a new search. Do not log tokens or request bodies.
- Treat health booleans as presence only. Check each provider separately and require matching identities, map vintage, district geometry and bill provenance.

- Test duplicate-submit lock, refresh mid-request, stale-detail cancellation, slow/failed providers, partial failures and explicit retry.
- Test actual data-heavy forms/profiles/bills at desktop, tablet and 320/390 mobile widths; maintain accessible labels, alt text and visible loading states.
- Shared Durable Object cap: 40 accepted API requests/minute. Geocoder pacing: at least 1.05 seconds and no concurrent upstream geocodes. Timestamps survive object eviction; addresses are not persisted to its database.
- Respect Nominatim and tile policies. Public Nominatim is low-volume, user-initiated only. Review a contracted provider and quotas before growth.
- Configure account-level edge abuse rules and error/429 alerts where appropriate. Test real-provider workloads on the selected plan after setting keys; fixture success is not proof of capacity or credentials.

## Repository and Release

- Keep My Rep naming consistent in UI, titles, descriptions, OG image/site name, WebSite schema, README and current release notes. Keep valid repository identifiers unchanged.
- Build only frontend/dist/client as assets. Do not publish source, private configuration, test fixtures or reports as website assets.
- Run npm run verify and both npm audits. Review dependency changes and lockfiles; known-vulnerability scans do not certify code security.
- Verify live metadata/assets/API error handling and compare build-info.json against the exact source commit/tree hash. Identify evidence-only commits explicitly.
- Run real-provider smoke checks separately with operator-managed secrets. Never count mocked success as real-provider success.
- Preserve a restore branch before destructive cleanup; review dependencies before removal. Retain compatible Durable Object bindings/migrations for rollback, not namespace deletion.
- Protect Cloudflare, GitHub and registrar accounts with MFA, restricted deployment permissions, recovery controls and appropriate incident procedures. These operator settings require separate verification.
- Clearly identify the site as independent, not an official government service. Review suspicious links/source changes; HTTPS alone does not certify an external site's identity.
