# Development roadmap

LeadScope AI is a local-first Universal Website & Marketplace Lead
Intelligence Chrome Extension. The implemented scanner is a limited,
user-triggered generic observation foundation, not universal production
support. Site/page-specific access and capability review remains a prerequisite
for broader extraction.

## Phase 0 — Project initialization (complete)

- React, strict TypeScript, Vite, CRXJS, Tailwind CSS, Lucide React, Dexie, and
  Zod project foundation.
- Manifest V3 popup, dashboard, background, and content entry points.
- Minimal existing permissions: `activeTab`, `scripting`, and `storage`;
  no broad host permissions.

## Phase 1 — UI preview (complete)

- Popup/dashboard components and fictional in-memory demo records.
- Demo leads and scores remain labeled preview data, not scan output.

## Phase 2A — Scanner foundation (complete)

- Manual active-tab scan lifecycle, typed results, and policy-before-reader
  ordering.
- Marketplace/restricted outcomes and fixture-based scanner tests.

## Phase 2B — Safe contact extraction module (complete; fixture-only)

- Reusable visible email, phone, website, social-link, business-name, and
  classification extraction with field provenance and confidence.
- Fixture tests exclude hidden content, form values, scripts, embedded JSON,
  and malformed values.
- This module is not connected to the Phase 3A live generic scanner.

## Phase 2C — Authorized Vercel contact test (historical; superseded)

- A previous phase temporarily enabled a single user-authorized Vercel test
  origin for controlled contact extraction.
- Phase 3A removes that origin's product-level special status. It is not
  listed as a production allowlist, and the generic live scanner does not
  perform contact extraction.

## Phase 3A — Universal website scanner architecture (complete)

- Replaced the single-origin policy with per-scan capability-based decisions:
  origin, category, page type, capabilities, access method, status, reason,
  and restrictions.
- Added a generic active-origin adapter that is selected only when the policy
  decision matches the current HTTPS origin and requested capability. There
  is no wildcard host allowlist or broad host permission.
- Added two-stage page checks. A limited eligibility reader runs only after
  policy approval; visible page information is read only after a second
  policy decision.
- Generic live observation is limited to page title, metadata description,
  and visible headings. It does not extract contacts or
  marketplace listings.
- HTTP, malformed/non-web URLs, known marketplace hosts, restricted hosts,
  private/authentication-like routes, authenticated indicators, origin
  changes, and unreviewed page types fail safely.
- Popup displays current page, page type, policy status/reason, capabilities,
  provenance, and only the generic fields actually observed.
- Tests cover unrelated origins, Vercel independence, HTTP, invalid URLs,
  marketplace/restricted policy, authentication/private contexts, unsupported
  page types, origin changes, adapter selection, and safe injection errors.
- Manifest permissions stay `activeTab`, `scripting`, and `storage`.

### Phase 3A limitations

- Generic context detection uses conservative URL and visible-control
  heuristics; absence of auth signals is not proof of public access or
  permission. Ambiguous pages must remain unsupported.
- The generic page type is `general-page`. Specialized page types have no
  reviewed adapter and are not parsed.
- Known marketplace hosts remain review-required. No marketplace scraping,
  listing analysis, or platform adapter is implemented.
- Unit tests use local mocks/fixtures. A real Chrome browser scan has not been
  performed as part of this phase.

## Phase 3B — Reviewed platform and page adapters (planned; not started)

- Select one platform/page type only after current access and policy review.
- Add exact host/route recognition, adapter capabilities, provenance, and
  sanitized fixtures for allowed and denied contexts.
- Keep marketplace extraction disabled until the chosen access method is
  approved. Do not bypass login, CAPTCHA, access controls, rate limits, or
  site restrictions.

## Phase 4 — Contact capability review (planned)

- Review whether and where the Phase 2B contact extractor may be used live.
- Gate each contact capability separately; preserve public-visible provenance,
  confidence, classification, and unavailable states.
- Never infer or fabricate private/personal information.

## Phase 5 — Lead intelligence (planned)

- Add evidence-based buyer/seller/freelancer/employer/business classification
  with an explicit unknown state.
- Keep observed facts, extraction confidence, inferred classifications, and
  explainable lead scores distinct.
- Do not describe scores as verified intent or certainty.

## Phase 6 — Local persistence and review (planned)

- Add a versioned Dexie schema, migrations, repository tests, and explicit
  user-reviewed save/update/delete flows.
- Store only permitted, necessary data locally and preserve source provenance.
- No accounts, cloud sync, subscriptions, or payment flows.

## Phase 7 — CSV export (planned)

- Export only user-selected/reviewed records.
- Escape values correctly and preserve source/provenance where appropriate.

## Release gates

- No site/page/capability is enabled without an explicit access and policy
  decision.
- No broad host permissions, crawling, automatic background scanning,
  authentication/CAPTCHA/access-control bypass, or rate-limit evasion.
- No success-shaped generic fallback for denied or unsupported contexts.
- No fabricated information; preserve field-level sources and honest missing
  states.
