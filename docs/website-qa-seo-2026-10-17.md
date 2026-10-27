# Local website QA, search intent and frontend performance — 17 October 2026

## Coverage and findings

The application has 116 page route files. The public production build was checked at 320, 390, 768, 1024 and 1440 pixels: 19 distinct public/auth/account-action pages, 95 viewport checks, zero document overflow, zero unexpected redirects and zero visible alert errors. This is a layout and route sweep; interactive and authenticated coverage is recorded separately below. The local build intentionally uses noindex because no canonical HTTPS deployment origin is configured.

Browser-visible issues found and addressed:

- The homepage's four navigation links wrapped into a third header row at 320 pixels, moving the hero farther down. The mobile navigation now uses the available row width more efficiently.
- `/pricing` claimed a one-month trial and immediate payment authorization even when the catalog displayed “Plans are being prepared.” Trial, billing and INR price notes now appear only when plans are actually available; the empty state gives accurate guidance.
- The authentication hero was a 2.53 MB PNG requested as a CSS background. It now uses a visually checked 253 KB JPEG with an image preload and no on-demand transform, avoiding a slow first request observed with the image optimizer.
- The shared SEO check omitted `/pricing` and did not verify internal links. Both are included now.

Local production browser baselines before these changes (synthetic, not field data): homepage TTFB 76 ms, LCP 284 ms, CLS 0; booking feature TTFB 31 ms, LCP 892 ms, CLS 0; pricing TTFB 22 ms, LCP 204 ms, CLS 0; login TTFB 36 ms, LCP 1,076 ms, CLS 0. The login hero was the reported LCP element. Measurements depend on local hardware, cache and network conditions.

## India search intent map

These are editorial targets, not measured volume, keyword difficulty or current rankings. Each intent has one primary URL; related wording should read naturally in visible copy and metadata.

| Primary page                                  | Search intent and query examples                                                | Product boundary                                                          |
| --------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `/`                                           | Bus booking and travel agency management software in India                      | Agency-operated workspace, not a public ticket marketplace                |
| `/features/bus-booking-software`              | Bus reservation software for travel agents; seat booking management; PNR lookup | Staff-booked trips and manually recorded payments; no OTA inventory claim |
| `/features/travel-agency-management-software` | Multi-branch travel agency management software; branch team roles               | Agency owner, branch admin and employee access                            |
| `/features/bus-fleet-management-software`     | Bus fleet and trip management software; bus seat layout software                | Vehicle, operator, driver, route and seat-layout records; no GPS claim    |
| `/guides/bus-booking-workflow`                | How an agency handles trip, seat, passenger and payment steps                   | Informational process guide that links to the booking feature             |
| `/guides/branch-team-permissions`             | How travel agencies assign branch responsibilities                              | Informational access guide that links to agency management                |
| `/pricing`                                    | Traos by DigolTech plan availability                                                | Avoid a published-price claim while the catalog is empty                  |

Search-result review showed strong competition for broad India software terms. [BOS](https://bos.center/bus-booking-api-india) and [QwikBus](https://qwikbus.in/) emphasize OTA/operator distribution, while [TraviDesk](https://www.travidesk.com/) and [MoonTrip](https://moontrip.app/) address broader agency management. Digol's current, supportable distinction is its own branch-operated booking, fleet and finance workflow. These observations guided the India-specific wording added to the existing feature pages; they do not establish any keyword position.

## SEO, AEO and GEO checks

The 12 indexable public page templates now participate in the SEO checker, including pricing. It verifies distinct titles and descriptions, one H1, canonicals, social metadata, visible FAQ questions with parseable structured data, working internal links, private noindex headers, unknown-page 404s, the social image, robots and sitemap behavior in production and preview configurations. The reference pages already have direct definitions, real workflows, related links, visible answers and limits on unsupported capabilities. No speculative AI markup or files were added. [Google's AI search guidance](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) emphasizes valuable original content and crawlability.

Actual rankings, index coverage, organic traffic, AI citations and field Core Web Vitals require a deployed HTTPS domain and webmaster/analytics access. At deployment, set `NEXT_PUBLIC_SITE_URL`, check indexability and canonical responses, submit the sitemap in Google Search Console and Bing Webmaster Tools, then use query impressions, clicks, indexed URLs and qualified leads as the ongoing baseline. Treat local browser metrics as diagnostics only.

## Verification status

- The final production build, web lint and typecheck passed. Translation coverage passed for all 1,235 strings in each of Hindi and Gujarati; the CSS class check reported no missing classes.
- The production SEO check passed 155 assertions across 12 intended search pages. On localhost these pages correctly remain noindex until an HTTPS site origin is configured.
- The final responsive sweep passed 95 checks across 19 public, auth and account-action URLs at 320, 390, 768, 1024 and 1440 pixels. It found no document overflow, visible alert errors or unexpected redirects. The sweep saved 38 full-page screenshots at 320 and 1440 pixels for visual review. The homepage, pricing, login, registration, contact and guide screenshots were inspected.
- The booking feature was checked at 320 pixels in Hindi and Gujarati. Its wide workflow table scrolls inside its container while the document stays within the viewport. The source article remains English, as marked by its language attribute.
- Final local login measurements after the image change: 187 ms TTFB, 352 ms LCP, zero CLS and 252,873 image response bytes. This is a synthetic local run, not a controlled before/after benchmark or a field Core Web Vitals result. Local INP was not measured.
- Protected owner, branch-admin, employee and platform screens were inventoried but could not be exercised in this run. The checked-in seed credential was rejected by the connected API, and neither Docker nor a local PostgreSQL instance is available to create isolated role fixtures. No shared database was seeded. Those pages, their populated and empty states, booking and seat flows, dialogs and role-specific interactions remain unverified in the current build. A role-scoped test account set or isolated local database is needed to complete that part of the plan.

The responsive scan is a route and layout check, not proof that every control on each page works. Browser interaction checks covered public navigation, pricing's empty catalog, the authentication layout and the feature article's language and table behavior. The current coverage should not be interpreted as completed authenticated end-to-end QA.
