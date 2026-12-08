# District Workspace Instructions

The public product name is exactly "My Rep" and its canonical domain is https://my-rep.app. Use that name in UI branding, page titles, social metadata/images, and WebSite structured data. The GitHub repository remains who-represents-me; do not confuse its identifier with the product name or rename its links.

The production target is the root Cloudflare Worker configuration for https://my-rep.app. The native API is in cloudflare/; React is prerendered into frontend/dist/client. Never deploy frontend/ source files as public assets. Python and Docker remain local alternatives. The sample is /demo, with ?demo=1 redirected by the production Worker, and must remain noindex. The Sites adapter below is static/demo-only, not the production API.

Selected direction: Product Design option 2, the district workspace. The user specifically wants districts shown visually. Preserve the search/profile sidebar, large interactive district map, selected profile/contact region, and bills table. Use sourced district geometry, and distinguish sample profiles from live officials. API credentials must stay server-side.

Run the local server yourself and open the preview in the browser available to this environment. Do not give the user server-start instructions when you can run it.

Before making substantial visual changes, use the Product Design plugin's `get-context` skill when the visual source is unclear or no longer matches the current goal. When the user gives durable prototype-specific design feedback, preferences, or decisions, record them in `AGENTS.md`.

When implementing from a selected generated mock, treat that image as the source of truth for layout, component anatomy, density, spacing, color, typography, visible content, and hierarchy.

Build app UI in `src/`. Keep `.openai/hosting.json`, `worker/index.js`, `scripts/prepare-sites-build.mjs`, and `tests/sites-worker.test.mjs` intact so the same local prototype can be handed to Sites. Before a Sites handoff, run `npm run build` and `npm run test:sites`; the build must leave `dist/client/index.html`, `dist/server/index.js`, and `dist/.openai/hosting.json`.
