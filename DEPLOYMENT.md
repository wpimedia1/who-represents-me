# Deploy Who Represents Me

The live site is React/Vite served by Flask and Waitress on the same origin. API keys remain on the server. The original Streamlit entrypoint is retained for local compatibility, but is not used by this deployment.

## Required configuration

- Python 3.11+ and Node.js 22 for a source deployment; alternatively Docker.
- `OPEN_API_KEY`: required OpenStates key, sent as `X-Api-Key`.
- `CONGRESS_API_KEY`: optional Congress.gov key, intentionally sent in the provider's `api_key` query parameter.
- `HOST`: defaults to `127.0.0.1`; set to `0.0.0.0` inside a managed container.
- `PORT`: defaults to `8080`.
- For local compatibility only, the server can read the existing ignored `.streamlit/secrets.toml`. Environment variables take precedence. Never copy this file into an image or frontend build.

## Source deployment

```sh
python -m venv .venv
# Activate the environment for your shell, then:
pip install -r requirements-api.txt
cd frontend
npm ci
npm run build
cd ..
python server.py
```

Open http://127.0.0.1:8080. During UI development, run Vite on port 4173; its `/api` proxy points to the backend on port 8080. The production server directly serves `frontend/dist/client`, so no Vite process is needed in production.

## Container deployment

Set the API keys in your shell or hosting provider's secret settings, then:

```sh
docker compose up --build -d
```

The supplied Dockerfile builds the frontend, installs only server runtime dependencies, and runs as a non-root user. The build context excludes `.streamlit`, environment files, Git metadata, and local caches. Compose binds localhost port 8080; put your TLS reverse proxy in front of it. A container hosting provider can build the same Dockerfile and route HTTPS to its internal port 8080.

The static Sites worker in `frontend/worker` can serve a design demo only. It cannot execute the Python API and is **not** the live-site deployment target.

## Service constraints

- One server process/replica is the supported baseline. Rate limiting and caching are process-local. Multiple replicas require a shared rate limiter/cache before using the public Nominatim service.
- Nominatim calls are serialized at least 1.05 seconds apart. The lookup/details API has a shared cap of 40 requests per minute. Tune upstream quotas and external edge controls before scaling.
- Search text is sent in a POST body, not the browser URL. Do not enable request-body logging or outbound HTTP debug logging. Congress query credentials must be redacted in outbound proxies and observability tools; an inbound reverse proxy normally does not see those server-to-provider requests.
- Street map tiles use OpenStreetMap. Follow its tile usage policy; choose a suitable contracted tile service if production traffic requires it. No tile scraping or offline bulk download is implemented.
- District source is explicitly versioned: Census BAS 2026, 119th Congressional Districts and 2024 state legislative districts; U.S. senators use 2026 whole-state boundaries. Review layer IDs in `server.py` when terms or boundaries change. A matching district number is required before overlaying a legislative boundary.
- OpenStates is primarily a state-legislature source. The app does not invent missing federal officials or use fuzzy name matching. Congress bill requests require an authoritative Bioguide ID.
- City or ZIP-level locations are approximate. A street address gives a better district match. The UI surfaces missing boundaries, unavailable contacts, provider failures, and empty bill results.
- The health endpoint confirms that the process is running and reports whether a lookup key is configured. It does not prove upstream credential validity.

## Release verification

```sh
pip install -r requirements-dev.txt
python -m pytest -q
python -m pip_audit -r requirements-api.txt
cd frontend
npm ci
npm run build
npm run test:sites
```

Before public release, perform one real address lookup using deployment secrets, confirm district vintage, verify HTTPS and headers, and confirm that logs do not contain keys or search bodies. No hosting account, DNS, or deployment is modified by generating these files.
