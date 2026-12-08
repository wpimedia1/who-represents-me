# Security Checklist for Public Deployment

This checklist covers the production React/Cloudflare Workers civic lookup site and the retained local Streamlit app. It is a release guide, not a claim that hosting-level controls have already been configured.

## 1) Secrets and API Keys
- Keep `.streamlit/secrets.toml` out of source control (already in `.gitignore`).
- Use distinct keys per environment (dev/stage/prod).
- Rotate keys immediately if leaked in logs, screenshots, or issue threads.
- Do not print secrets in UI, stack traces, or structured logs.
- OpenStates key is sent in `X-Api-Key` header (preferred for URL hygiene).
- Congress.gov currently uses `api_key` query parameter for compatibility.
- Redact `api_key` in outbound proxies and HTTP tracing. An inbound reverse proxy normally does not see server-to-provider URLs. Disable request-body logging to avoid retaining searched addresses.
- Keep keys out of browser bundles, `VITE_*` variables, images, and container layers.

## 2) Transport and Network
- Enforce HTTPS end-to-end.
- Server outbound hosts include `v3.openstates.org`, `api.congress.gov`, `nominatim.openstreetmap.org`, and `tigerweb.geo.census.gov`. Browsers also retrieve OpenStreetMap tiles and provider-supplied official photos.
- Apply request timeouts for all external calls.
- Do not retry blindly; expose provider outages and Retry-After for user-initiated recovery.
- Keep public Nominatim traffic below 1 request per second globally. The production Durable Object persists timing across eviction and prevents overlapping calls. Legacy Python alternatives have process-local limits and must not be scaled independently against that public service.

## 3) Input and Output Safety
- Treat all user-provided location strings as untrusted input.
- Never execute or eval user input.
- Render provider/user values as escaped text. Avoid `dangerouslySetInnerHTML` and untrusted map tooltip HTML. Allow only validated HTTPS source links and validated phone/email links.
- Verify CSP, clickjacking protection, MIME-sniffing protection, and HTTPS at the actual public origin. Add HSTS only after HTTPS is confirmed.
- Make the service identity and data providers clear; do not imply official government affiliation. Protect DNS/registrar accounts and use an unambiguous domain to reduce spoofing/phishing risk.
- Keep errors actionable but sanitized (no raw exception dumps containing internals).

## 4) Access Control and Auth Scope
- Current repo has no user auth subsystem.
- Login/logout/password-reset controls are N/A until auth is introduced.
- If auth is added later, require secure logout invalidation, expiring reset tokens, CSRF controls, and brute-force rate limits.

## 5) State and Abuse Controls
- Prevent duplicate submissions while a request is in-flight.
- Ensure refresh/re-entry does not crash state handling.
- Production API: shared 40-request/minute cap, 4096-byte streamed request limit, browser in-flight guard, and entry-bounded memory caches. Durable Object rate counters survive eviction. Legacy Python limits remain process-local.
- Add rate limiting upstream (proxy/CDN) when the hosting platform allows it.
- Never cache upstream error responses.

## 6) Mobile and UX Resilience
- Validate key actions on narrow viewports before release.
- Ensure primary action controls remain visible and non-overlapping.

## 7) Dependency and Supply Chain
- Pin and regularly update dependencies.
- Run tests on every PR.
- Add dependency vulnerability scanning in CI (for example, `pip-audit`).

## 8) Logging, Monitoring, and Incident Readiness
- Log request failures and status codes without sensitive payloads.
- Alert on sustained 4xx/5xx/429 spikes.
- Keep a rollback procedure (branch/tag) for rapid restore. Preserve Durable Object bindings and migrations when rolling back code; see DEPLOYMENT.md.

## 9) Verification Gates Before Release
- Run the full automated test suite.
- Verify the actual live deployment, not only the static/demo adapter. Confirm empty results, provider outages, long mobile content, and stale-request cancellation.
- Confirm OpenStates key appears only in headers.
- Confirm Congress key behavior remains intentionally query-based unless endpoint verification proves header parity.
- Recheck docs and deployment commands against actual entrypoint file names.

## Cloudflare Release Controls
- Store provider keys as Worker Secrets, never build variables or plaintext dashboard variables.
- Verify the public build-info.json against the local source-tree hash, not just the Git commit when the worktree is dirty.
- Automatic invocation logs and traces are disabled; sanitized API route/status/duration logs remain enabled. Review account-level logging and log retention separately.
- Configure operator alerts and edge abuse controls for sustained error/429 spikes; these account-level actions are not automated by this repository.
- Protect Cloudflare, GitHub, registrar, and recovery accounts with MFA and least privilege. Restrict production deployment permissions.
- Robots exclusions and noindex are not authentication; keep all credentials and private files out of public assets.
