# My Rep

[My Rep](https://my-rep.app) is an independent, open-source U.S. representative lookup: district maps, office contacts, and recent sponsored bills. It is not a government website.

**One application, one runtime:** React/Vite frontend and a native Cloudflare Workers API. No Docker, Flask, Streamlit, or alternate static-host backend is required or supported. The existing GitHub repository name `who-represents-me` is an identifier, not the product name.

## Run Your Own Copy

Use Node.js 22 and Git. Clone or fork this repository, then from its root:

```sh
npm ci
npm run build
npm run dev
```

Open http://127.0.0.1:8787. Copy `.dev.vars.example` to `.dev.vars` and put **your own** OpenStates and Congress.gov keys there for local lookup. That private file is ignored by Git. No keys are needed to build, run automated fixture tests, or inspect the labeled `/demo`.

For your own deployment, follow [DEPLOYMENT.md](DEPLOYMENT.md): use your own Cloudflare account, Worker name, domain, and secrets. Do not deploy a fork using the project's domain configuration unchanged. The public deployment owner manages its secrets separately; no maintainer keys are distributed.

## Verify

```sh
npx playwright install chromium
npm run verify
npm audit
npm --prefix frontend audit
```

`verify` builds, typechecks, runs Worker/service tests and desktop/mobile browser tests, verifies metadata, and dry-runs deployment. Test HTTP responses are isolated fixtures, never production substitutes. After configuring your own keys, `npm run test:providers -- https://your-domain.example` checks real providers separately. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Behavior and Sources

For an actual deployed UI lookup (without browser fixtures), run `npm run test:live-browser -- https://your-domain.example` after configuring your own runtime secrets. This opt-in check consumes real provider quota and records desktop/mobile evidence in ignored `output/`.

- User-submitted locations are geocoded with Nominatim. City/state or ZIP queries work without exact street formatting; repeated spaces/commas and Unicode presentation forms are normalized. City/ZIP centers are explicitly approximate. Arbitrary spelling correction is not promised, and ambiguous places should be refined with a state or street address.
- OpenStates provides representatives and state bills. Federal coverage depends on its returned records. Congress.gov bills require an authoritative Bioguide ID; names are never guessed.
- A conflicting or uncertain street match requires confirmation before lookup. A confirmed point or city/ZIP center is not a verified residential address.
- Census outlines use the ACS 2025 archive: 119th Congress, 2024 state legislative districts and 2025 state boundaries for U.S. senators. The U.S. House map expires at the end of the term. Confirm election boundaries with election authorities.
- Last action and Record updated describe different events. Missing dates and unavailable sources are labeled, not estimated.
- Missing district data is labeled unavailable, not assumed statewide. Missing records and outages are explicit; fictional demo data is never returned by live APIs.
- Searches use POST, not browser URLs. Refresh clears the search. No account, advertising, analytics, or browser location storage is added.
- `/demo` is a labeled, noindex example using fictional people/bills and sourced sample geometry. It is not an unfinished API or fallback for failed lookup.

## Repository

```text
cloudflare/             Worker routing, providers, limits, and runtime tests
frontend/src/           UI, standalone district map, page metadata, labeled demo
frontend/public/        Referenced icons, social image, example/demo assets
frontend/scripts/       Prerender and sample-geometry maintenance
scripts/                Release, real-provider, and brand-asset tools
shared/                 Reviewed map sources and geometry checks
tests/browser/          Automated successful/failed UI flows at four widths
wrangler.jsonc          Worker, assets, domain, and environment configuration
playwright.config.mjs   Browser tests and isolated local Worker startup
.devcontainer/          Node/Workers Codespaces setup
.github/workflows/      Build, test, and audit CI
```

[Security checklist](SECURITY_CHECKLIST.md) | [Deployment](DEPLOYMENT.md) | [Contributing](CONTRIBUTING.md) | [Change history](CHANGELOG.md) | [Release evidence](RELEASE_VERIFICATION.md)

[December audit ledger](REPAIR_PLAN.md) | [Search readiness review](SEO_AUDIT.md)

MIT license. Earlier implementations remain in Git history, not as competing runnable applications in this checkout.
