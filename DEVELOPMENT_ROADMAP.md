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

## Phase 1 — UI preview (historical)

- An earlier dashboard used fictional in-memory sample records.
- Those records and demo-only dashboard views were removed when the dashboard
  was connected to real locally saved leads.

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

## Product pivot — Generic multi-lead foundation (implemented baseline)

The product experience now prioritizes multiple lead records from one manually
scanned page instead of displaying page metadata as the primary result.

- Added Zod-validated lead contracts for source/profile URLs, optional business
  and project fields, contact methods, category, opportunity classification,
  score reasons, evidence, confidence, deduplication key, and timestamp.
- The injected generic reader observes only bounded repeated visible card
  groups: at most 100 records, 2,000 text characters and 20 visible links per
  record. It does not crawl or follow any links.
- The discovery engine validates each target web URL, filters irrelevant cards,
  classifies evidenced web-service, business, project, buyer, and job signals,
  and deduplicates repeated records while retaining source evidence.
- Public contact hints are extracted only from business-context cards. Project
  cards without business context do not expose email/phone fields, and
  contact-like text is redacted from returned descriptions and evidence.
  Missing public contact information is rendered as “Not publicly available.”
- Popup results are separate lead cards with search, category filter, sorting,
  source links, evidence details, and score explanations. Demo records are not
  mixed with scan results or dashboard data.
- Scores are deterministic rules, not an AI result: service evidence (+30),
  explicit project/buyer/hiring intent (+25), budget (+15), business context
  (+10), visible listing link (+10), and public business contact (+10), capped
  at 100. Confidence is a separate structural heuristic capped at 90%.
- Marketplace hosts, including Bikroy, remain review-required and have no
  content adapter. Generic card discovery is not platform-specific extraction.
- Deterministic fixtures cover multiple projects/business cards, deduplication,
  irrelevant and credentialed links, business contacts, provenance, score
  reasons, and private/origin-mismatch contexts.

## Phase B — Persistent lead management (implemented)

- Added a versioned Dexie/IndexedDB database and a repository that validates
  Zod lead records before writes, derives duplicate identity from a validated
  HTTPS source hostname and credential-free profile URL, and enforces a unique
  identity index.
- Popup scan results remain temporary unless the user saves a result.
  Re-saving the same identity updates the record and retains evidence,
  contact provenance, source URLs, discovery/save times, and confidence.
- The dashboard reads only persisted saved leads. It supports record editing
  and deletion, search, category/opportunity/score filters, sorting,
  loading/error/empty states, and counts from the real local database.
- CSV export includes source/profile URLs, contacts, evidence, provenance,
  confidence, scoring explanations, and lifecycle timestamps. Cells are
  escaped and formula-like values are neutralized.
- Deterministic repository tests cover validation, duplicate updates,
  persistence after database close/reopen, edit/delete, filters, evidence
  retention, and CSV escaping. A fake IndexedDB test shim is used only in
  development tests.
- No extra Chrome permission is used; IndexedDB is scoped to the extension
  origin. Marketplace adapters, AI, crawling, and cloud services remain out
  of scope.

### Phase B verification limits

- Repository tests verify IndexedDB behavior using deterministic in-memory
  IndexedDB. They do not prove persistence in an installed Chrome extension
  across popup/dashboard reloads.
- No real Chrome extension scan or browser-level extension validation has
  been performed.

## Later milestone — Reviewed platform/page adapters (not started)

- Review one platform/page type at a time, beginning with its access rules and
  whether public observation is permitted.
- Add narrowly scoped policy, adapter capabilities, evidence contracts, and
  sanitized allowed/denied fixtures.
- Keep marketplace extraction disabled until explicitly reviewed. Bikroy,
  Fiverr, Upwork, Freelancer.com, and other marketplace adapters remain
  disabled. Do not
  bypass login, CAPTCHA, access controls, rate limits, or site restrictions.

## Later milestone — Lead intelligence (planned)

- Extend the current deterministic business/project/job categories with
  separately reviewed buyer/seller/freelancer/employer classification.
- Evaluate the current heuristic scoring rubric against authorized fixture
  cases before changing weights.
- Keep observed facts, extraction confidence, inferred classifications, and
  explainable lead scores distinct.
- Add AI only if separately approved and without external/cloud data transfer;
  no AI model is currently called.
- Do not describe scores as verified intent or certainty.

## Release gates

- No site/page/capability is enabled without an explicit access and policy
  decision.
- No broad host permissions, crawling, automatic background scanning,
  authentication/CAPTCHA/access-control bypass, or rate-limit evasion.
- No success-shaped generic fallback for denied or unsupported contexts.
- No fabricated information; preserve field-level sources and honest missing
  states.
