# Paid public launch readiness — 23 November 2026

Target: Indian travel agencies; Plus and Pro subscriptions with a one-month trial; one public origin on Hostinger PM2. Internal/demo users may exist. This report records repository changes and remaining evidence, not a claim that the production system is launch ready.

| Gate                      | Current state                                                         | Release requirement                                                                                 |
| ------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Reproducible code release | PM2 release, rollback, Nginx templates and runbook added              | Rehearse on staging and verify on the actual VPS                                                    |
| Security route coverage   | Route inventory refreshed to 221 routes; evidence checker implemented | Complete 1,547 route scenario results plus the external gates, with report references               |
| Database security         | Read-only strict audit and restricted-role template added             | Run against actual staging and production runtime roles; confirm TLS and grants                     |
| Paid signup               | Public pricing and registration now require published provider offers | Set approved live prices and Razorpay configuration; verify test and live flows                     |
| Legal and commercial      | Approval fields and public documents exist                            | Owner and counsel approve entity details, retention, terms, prices, tier promises and tax treatment |
| Sales inquiries           | Contact submissions now persist a retryable notification job          | Set `CONTACT_EMAIL`, test delivery, monitor failed jobs and assign lead response ownership          |
| Measurement and discovery | Plausible integration and SEO controls exist                          | Configure domain and goals; verify live events, canonical URLs, sitemap and indexing                |
| Recovery and monitoring   | Scripts and checklist are documented                                  | Restore backup, rehearse rollback, verify alert destination and controlled load                     |

The release gate is intentionally failing until evidence is supplied. No real provider credentials or production access were available in this repository work, so external verification remains outstanding.

## Owner-controlled launch checklist

1. Supply approved final Plus/Pro prices, feature and support promises, tax treatment, legal entity/contact details, and reviewed terms/privacy content. Avoid publishing an unverified claim such as an AI integration or a response-time guarantee.
2. Configure Supabase restricted runtime and migration roles, CA-verified TLS, backups, and a separate staging project. Confirm Data API policy and default privileges with the strict audit.
3. Configure ReLoop sender domains, `CONTACT_EMAIL`, Razorpay live Subscriptions and webhook, and Plausible goals named `Registration Completed`, `Subscription Authorized`, and `Demo Inquiry Submitted`; use `/pricing` as a pageview goal. The integration does not attach passenger or account identifiers to these events.
4. Complete staged browser, billing, email, security, restore, rollback, performance, and monitoring evidence. Record results in `security-release-evidence.json` and pass the release gate.
5. Deploy the reviewed commit using `VPS_SETUP.md`, verify the public journeys, then enable `SEO_INDEXABLE=true` and submit the sitemap in Google Search Console and Bing Webmaster Tools.

## Known verification limits

The full API test suite, web security tests, typecheck, production build, Prisma validation, route inventory, and high-severity dependency audit pass locally. The repository-wide lint and formatting commands still report pre-existing violations; CI lints changed application source and checks changed-file formatting while that backlog is resolved. The existing billing integration test fixture has lint violations and is outside that narrowed lint step; its tests pass. The translation audit also reports untranslated phrases, so multilingual marketing claims need review before launch. Shell scripts were normalized for Linux but have not been exercised on the target VPS. The public hostname did not resolve from this environment, so DNS, TLS, and live flows remain unverified.
