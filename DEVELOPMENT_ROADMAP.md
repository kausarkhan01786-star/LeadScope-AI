# Development roadmap

LeadScope AI is a local-first Universal Website & Marketplace Lead
Intelligence Chrome Extension. The implemented scanner provides limited,
user-triggered generic discovery, not universal production support.
Site/page-specific access and capability review remains a prerequisite for
broader extraction.

## Phase 0 — Project initialization (complete)

- React, strict TypeScript, Vite, CRXJS, Tailwind CSS, Lucide React, Dexie, and
  Zod project foundation.
- Manifest V3 popup, dashboard, background, and content entry points.
- Minimal existing permissions: `activeTab` and `scripting`; no broad host
  permissions.

## Phase 1 — UI preview (complete)

- Popup/dashboard components and fictional in-memory demo records.
- Demo leads and scores remain labeled preview data, not scan output.

## Phase 2A — Scanner foundation (complete)

- Manual active-tab scan lifecycle, typed results, and policy-before-reader
  ordering.
- Marketplace/restricted outcomes and fixture-based scanner tests.

## Phase 2B — Safe contact extraction module (complete)

- Reusable visible email, phone, website, social-link, business-name, and
  classification extraction with field provenance and confidence.
- Fixture tests exclude hidden content, form values, arbitrary scripts,
  embedded non-JSON-LD payloads, and malformed values.
- Normalization, classification, confidence, and provenance helpers are reused
  by the Phase 3B generic discovery path.

## Phase 2C — Authorized Vercel contact test (historical; superseded)

- A previous phase temporarily enabled a single user-authorized Vercel test
  origin for controlled contact extraction.
- Phase 3A removed that origin's product-level special status. It is not a
  production allowlist; Vercel hosts follow the same generic policy as other
  eligible origins.

## Phase 3A — Universal website scanner architecture (complete)

- Replaced the single-origin policy with per-scan capability-based decisions:
  origin, category, page type, capabilities, access method, status, reason,
  and restrictions.
- Added a generic active-origin adapter that is selected only when the policy
  decision matches the current HTTPS origin and requested capability. There
  is no wildcard host allowlist or broad host permission.
- Added two-stage page checks. A limited eligibility reader runs only after
  policy approval; page information is read only after a second policy
  decision.
- Generic live observation is limited to page title, metadata description,
  and visible headings. It does not activate marketplace extraction.
- HTTP, malformed/non-web URLs, known marketplace hosts, restricted hosts,
  private/authentication-like routes, authenticated indicators, origin
  changes, and unreviewed page types fail safely.
- Popup displays current page, page type, policy status/reason, capabilities,
  provenance, and only the generic fields actually observed.
- Tests cover unrelated origins, Vercel independence, HTTP, invalid URLs,
  marketplace/restricted policy, authentication/private contexts, unsupported
  page types, origin changes, adapter selection, and safe injection errors.
- Manifest permissions are `activeTab` and `scripting`.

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

## Phase 3B — Advanced page discovery engine (complete)

- Added metadata discovery for title, description, canonical URL, Open Graph,
  Twitter, and application-name fields. Conflicting values remain attributed
  to their separate sources.
- Added allowlisted Organization, LocalBusiness, ProfessionalService, and
  ContactPoint discovery from JSON-LD; visible Microdata and RDFa are supported
  for business-related properties.
- Connected the generic adapter to public business contact hints from visible
  text/anchors and supported business structured data. It validates email,
  phone, website, and social-host values and requires business context.
- Preserves source type/location, evidence reference, confidence, and
  discovery timestamp; duplicate values merge evidence rather than discard it.
- The reader rechecks origin, exact page location, page type, and visible
  access signals after policy approval. Hidden text, arbitrary scripts,
  non-JSON-LD embedded data, private profiles, and unsupported contexts are
  excluded.
- Added deterministic fixtures for Organization/LocalBusiness JSON-LD,
  Microdata, RDFa, malformed/empty data, conflicting metadata, duplicate
  contacts, invalid values, and provenance.
- No marketplace extraction, crawling, external API, broad host permission,
  AI scoring, or persistence was added. Live browser testing has not been
  performed.

### Phase 3B limitations

- Generic policy applies only to a user-selected HTTPS page that passes
  conservative eligibility heuristics. It does not prove that the page is
  public or that a site permits automated observation.
- Structured data is publisher-provided and may be stale or inaccurate.
  Confidence records evidence quality, not independent verification.
- Marketplace hosts remain review-required and have no extraction adapter.

## Phase 3B.1 — Security and reliability hardening (complete)

- JSON-LD contact points must declare `ContactPoint`; nested Person email and
  phone values are retained only when present in visible text or visible
  anchors. Unsupported contact-point entity types are ignored.
- Added selected Schema.org business types, including Dentist, Hotel,
  LegalService, and AutoDealer, without treating arbitrary `*Business` names
  as supported types.
- Expanded private-route and authenticated-control checks. These remain
  heuristics and do not prove a page is public or authorized.
- Source contact URLs reject credentials, non-HTTPS protocols, and hostname
  mismatches. The unused Chrome `storage` permission was removed.

## Phase 3C — Reviewed platform/page adapters (planned; not started)

- Review one platform/page type at a time, beginning with its access rules and
  whether public observation is permitted.
- Add narrowly scoped policy, adapter capabilities, evidence contracts, and
  sanitized allowed/denied fixtures.
- Keep marketplace extraction disabled until explicitly reviewed. Do not
  bypass login, CAPTCHA, access controls, rate limits, or site restrictions.

## Phase 4 — Lead intelligence (planned)

- Add evidence-based buyer/seller/freelancer/employer/business classification
  with an explicit unknown state.
- Keep observed facts, extraction confidence, inferred classifications, and
  explainable lead scores distinct.
- Do not describe scores as verified intent or certainty.

## Phase 5 — Local persistence and review (planned)

- Add a versioned Dexie schema, migrations, repository tests, and explicit
  user-reviewed save/update/delete flows.
- Store only permitted, necessary data locally and preserve source provenance.
- No accounts, cloud sync, subscriptions, or payment flows.

## Phase 6 — CSV export (planned)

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
