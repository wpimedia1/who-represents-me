# Who Represents Me

A Streamlit app that finds elected representatives by location using the OpenStates API and Congress.gov API, including recent bill activity.

## Setup

### 1) Clone and install

Requires Python 3.11 or newer (`streamlit==1.68.0` does not install on 3.10). On Streamlit Community Cloud, select Python 3.11+ in the app's Advanced settings.

```bash
git clone https://github.com/wpimedia1/who-represents-me.git
cd who-represents-me
pip install -r requirements.txt
```

### 2) Add API keys

Create `.streamlit/secrets.toml` in the project root:

```toml
OPEN_API_KEY = "your-openstates-api-key"
CONGRESS_API_KEY = "your-congress-gov-api-key"  # optional
```

- OpenStates key (required): https://openstates.org/accounts/signup/
- Congress.gov key (optional): https://api.congress.gov/sign-up/

Do not commit `secrets.toml`; it is ignored by `.gitignore`.

### 3) Run

```bash
streamlit run streamlit_app.py
```

## Tests

Install the development tools, then run the full test suite:

```bash
pip install -r requirements-dev.txt
python -m pytest -q
```

CI (`.github/workflows/ci.yml`) runs the same tests and `pip-audit` on every push to `main` and every pull request.

## Security Notes

- OpenStates key is sent in `X-Api-Key` header.
- Congress.gov key is intentionally sent as `api_key` query parameter for provider compatibility.
- If you deploy behind a reverse proxy, disable or redact query-string logging for `api_key`.
- Geocoding uses the public Nominatim server. The app spaces Nominatim calls at least 1 second apart across all users, as its usage policy requires.
- Lookups are limited per browser session (`SESSION_COOLDOWN_SECONDS`) and app-wide (`GLOBAL_MAX_LOOKUPS_PER_MINUTE`) in `streamlit_app.py`. Set these to fit your API key quotas.
- Upstream API failures are shown to the user but never cached, so a retry reaches the API again.
- See [SECURITY_CHECKLIST.md](SECURITY_CHECKLIST.md) for deployment guidance.

## Project Structure

```text
streamlit_app.py
tests/test_streamlit_app.py
requirements.txt          # runtime dependencies (pinned)
requirements-dev.txt      # test and audit tools
.github/workflows/ci.yml
SECURITY_CHECKLIST.md
```

## License

MIT
