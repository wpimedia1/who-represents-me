# My Rep Search Readiness

December 11, 2026. Scope: the maintained HTTPS origin, every indexable route, the sample, errors and the lookup journey. This is a review of the application, not a Search Console submission. Use [release evidence](RELEASE_VERIFICATION.md) for measured results and the [issue ledger](REPAIR_PLAN.md) for blockers. A sitemap alone is not acceptance. On application commit 37c21fa the ten items below passed the relevant automated, visual and production checks. The detailed results distinguish fixture-only cases from live evidence.

## Findings and priorities

1. Accuracy and trust first. A road/ZIP conflict must not silently choose a representative. The mutable Census service had already moved to a different Congress. The repair adds explicit location confirmation, dated layers and term checks. Disclose point precision, missing coverage, source and bill-date semantics. Require live controls, not just example data.
2. Repair freshness signals. Previously the displayed date was hardcoded. Use a per-page reviewed date for visible dates where present, schema and sitemap. Do not update untouched About or error content just because the build ran. Keep sample profiles, addresses and API responses out of the index.
3. Test discovery, responsive use and rendering together. Check direct HTTP responses, raw HTML with JS disabled, rendered DOM, canonical routing, mobile controls, and real lookup separately. See [release checks](scripts/verify-release.mjs), [browser checks](tests/browser/seo.spec.mjs) and [workspace checks](tests/browser/workspace.spec.mjs).

## Editorial and navigation review

| URL | Distinct search task | Content, attribution and next action |
| --- | --- | --- |
| / | Find representatives and district by location | One search heading, above-fold form, approximate-location guidance and a labeled Detroit map example. No claim that city centers identify a home district. |
| /about | Identify who operates My Rep | Independent status, public project history and issue tracker. Not an election authority. No fictional author, endorsements or official status. |
| /how-it-works | Understand a lookup or troubleshoot | Search, compare a candidate, choose an official, inspect map vintage and check sources. Links to data limitations and search. |
| /data-sources | Verify boundaries, bills and attribution | Primary Census layers, Congress.gov, OpenStates, election offices and OSM terms. Dated records are not a voting eligibility decision. |
| /privacy | Understand location handling | POST submission, provider disclosure, cache and confirmation lifetime, browser behavior, infrastructure and safe reporting. |

All five pages have distinct intent, titles, descriptions, visible H1s, subordinate sections, and direct footer links. Concise titles prioritize intent over padding to a character target. The query plan is qualitative, not a keyword-volume or ranking claim. A one-language U.S. site needs no invented language variants or separate regional domains. Sample data is never a local landing page. Do not generate city/ZIP pages without unique, sourced public information, editorial review, term updates, measurable demand and a maintenance plan.

## Ten-item acceptance and technical review

| Check | Evidence required |
| --- | --- |
| Custom 404 | Unknown route returns HTTP 404, noindex and a useful route back, not an indexable app shell. |
| CTA above fold | Find representatives button fits the initial viewport including 320 x 640; information pages link back to search. |
| Page titles | Raw and rendered titles match each page record and exact My Rep brand. |
| Descriptions | Distinct task-specific text matches raw HTML, rendered DOM and JSON-LD. |
| Open Graph | Canonical OG URL, title, description, site, alt and retrievable 1200 x 630 card. |
| Favicon set | SVG, 32px PNG and 180px touch icon must resolve and match shipped files. |
| robots.txt | Allow normal site discovery; restrict API paths. Named search bots and training crawlers have separate rules. Voluntary crawler directives are not authentication. |
| sitemap.xml | Exactly the five canonical URLs with truthful lastmod. Demo, error, alias, search-result and API URLs excluded. |
| Image alternatives | Informative map example and profile alt text, empty alt for redundant decorative portraits. No image without an alt attribute. |
| Loading states | Prevent repeat submissions, expose lookup, boundary, bill and demo waits, allow correction and recovery. |

Verify HTTP/www, trailing slash, index and HTML aliases reach the intended canonical without loops; never redirect writes or accept arbitrary hosts. Compare canonical tags, noindex exclusions, actual response codes, JSON-LD and CSP. WebSite/WebPage describe the independent site; no unverified Person, government, review, FAQ or rich-result claims. Answers about sources, dates, limitations and privacy are available in HTML. The optional llms.txt points to the same five public pages; it does not guarantee citations or model access.

## Performance and limits

Verified at 1440/768/390/320 widths, heading order, visible controls, overflow and local fonts. Entry code is separate from Leaflet and the demo; do not load example portraits on the lookup route. The preview is dimensioned and high priority. The initial footer link width and incorrect intrinsic preview width were corrected. Local and production five-page browser checks passed at all four widths. Live initial LCP samples ranged from 248 to 1664 ms, with shift sums at most 0.003 rounded. Record lab navigation/paint and movement separately from field metrics. The sum of initial observed shifts is not a full-session CLS measurement. Check [Google's Core Web Vitals guidance](https://developers.google.com/search/docs/appearance/core-web-vitals) against actual field data when available: LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 at the 75th percentile. A local browser run cannot certify those values.

## Search Console

Not submitted by this review. After outstanding release gates are resolved, verify the correct property, inspect the home and information URLs including rendered output, Google-selected canonical, exclusions and indexing, review security issues and manual actions, then monitor sitemap processing, experience reports, links and search performance by query, page and device. Compare changes over time. Ownership, crawl history, backlinks, indexing, clicks, engagement, Core Web Vitals field data and external AI citations are not established by the repository. See [Google Search Console guidance](https://developers.google.com/search/docs/monitor-debug/search-console-start).
