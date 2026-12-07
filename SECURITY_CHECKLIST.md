# Security Checklist for Public Deployment

This checklist covers the live React/Flask civic lookup site and the retained local Streamlit app. It is a release guide, not a claim that hosting-level controls have already been configured.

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
- Apply conservative retry behavior only for transient rate limits.
- Keep public Nominatim traffic at or below 1 request per second for the whole app (enforced separately in `server.py` and `streamlit_app.py`). Do not run multiple replicas against that service without a shared limiter.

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
- Live API: shared 40-request/minute cap, 4096-byte request limit, browser in-flight guard, and process-local bounded cache. Legacy Streamlit additionally uses `SESSION_COOLDOWN_SECONDS` and `GLOBAL_MAX_LOOKUPS_PER_MINUTE`. Counters reset on restart.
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
- Keep a rollback procedure (branch/tag) for rapid restore.

## 9) Verification Gates Before Release
- Run the full automated test suite.
- Verify the actual live deployment, not only the static/demo adapter. Confirm empty results, provider outages, long mobile content, and stale-request cancellation.
- Confirm OpenStates key appears only in headers.
- Confirm Congress key behavior remains intentionally query-based unless endpoint verification proves header parity.
- Recheck docs and deployment commands against actual entrypoint file names.
