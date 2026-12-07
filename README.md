# Who Represents Me

A district-map workspace for finding elected representatives, office contacts, and recent sponsored bills. The live React interface follows the selected map-first design: search/profile sidebar, geographic district overlay, contact panel, and bill list. Flask and Waitress serve both the UI and credentialed APIs on one origin.

## Run the Live Site

Requires Python 3.11+ and Node.js 22.

```sh
python -m venv .venv
# Activate .venv for your shell, then:
pip install -r requirements-api.txt
cd frontend
npm ci
npm run build
cd ..
python server.py
```

Open http://127.0.0.1:8080. Configure `OPEN_API_KEY` in the server environment; `CONGRESS_API_KEY` enables federal bills. For local compatibility, the server also reads the ignored `.streamlit/secrets.toml`:

```toml
OPEN_API_KEY = "your-openstates-key"
CONGRESS_API_KEY = "your-congress-key"
```

Environment variables take precedence. Never put credentials in frontend code or `VITE_*` variables. Get keys from [OpenStates](https://openstates.org/accounts/signup/) and [Congress.gov](https://api.congress.gov/sign-up/).

[DEPLOYMENT.md](DEPLOYMENT.md) covers Docker, environment configuration, TLS, provider limits, and release checks. The site is not automatically published by building it. Streamlit Cloud is no longer the deployment target.

## Data and Behavior

- U.S. location search uses Nominatim; city and ZIP results are marked approximate.
- OpenStates supplies officials and state bills. Federal officials appear only when supplied by OpenStates; Congress bills require an authoritative Bioguide ID.
- Census TIGERweb supplies real district geometry, matched to the selected official. Configured layers represent the 119th Congress, 2024 state legislative districts, and 2026 state boundaries for U.S. senators. These are versioned records, not guaranteed current election boundaries.
- Missing data and provider errors are explicit. No fuzzy federal matching or fabricated districts are used.
- Refresh starts a clean search; addresses are not persisted in browser storage or URLs. Temporary server caches are process-local.
- `/?demo=1` opens a separately labeled sample workspace with fictional profiles and bills. The default route uses live APIs.

## Verification

```sh
pip install -r requirements-dev.txt
python -m pytest -q
python -m pip_audit -r requirements.txt -r requirements-api.txt
cd frontend
npm ci
npm run build
npm run test:sites
```

CI runs Python tests, dependency auditing, the frontend build, and static-worker tests. Browser verification instructions and visual evidence are in [frontend/README.md](frontend/README.md) and [frontend/design-qa.md](frontend/design-qa.md). Live browser checks require configured provider credentials and network access.

## Security

OpenStates authentication stays in `X-Api-Key`; Congress.gov intentionally uses its provider-compatible `api_key` query parameter. Outbound proxy/debug logs must redact that query key. API credentials never reach the browser. JSON-only requests, bounded input, request timeouts, a shared API rate cap, security headers, and sanitized errors are implemented. Public deployment still requires HTTPS, appropriate edge controls, and a review of provider capacity. See [SECURITY_CHECKLIST.md](SECURITY_CHECKLIST.md).

## Repository Layout

```text
server.py                  # live API and production static server
frontend/                  # selected React district-map UI and browser checks
requirements-api.txt       # live server dependencies
Dockerfile                 # complete UI + API image
compose.yaml               # local container configuration
DEPLOYMENT.md              # deployment and operational instructions
tests/                     # live API and legacy Streamlit tests
scripts/smoke_live.py       # optional real-provider smoke check
streamlit_app.py           # retained legacy/local Streamlit app
requirements.txt           # legacy Streamlit dependencies
requirements-dev.txt       # combined test/audit environment
.github/workflows/ci.yml
SECURITY_CHECKLIST.md
```

The legacy app is still available with `pip install -r requirements.txt` and `streamlit run streamlit_app.py`; it is not used by the new deployment.

## License

MIT
