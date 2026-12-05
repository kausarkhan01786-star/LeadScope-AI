# LeadScope AI architecture

LeadScope AI is a local-first client and lead discovery Chrome Extension.
The generic workflow is manual and limited to identifying multiple linked,
visible business and opportunity cards on an eligible current page. It does
not make the entire page one lead, and it is not universal production support:
each additional page type or marketplace capability requires separate
implementation and policy review.

## Current implementation

- **Popup** (`src/popup/`): user-triggered scan action, active-page status,
  policy explanation, and individual lead cards with search, category
  filtering, sorting, public contact hints, source evidence, confidence, and
  rule explanations. Scan results are temporary until individually saved.
  Saving an existing identity updates its record with newly observed data.
  Metadata is no longer the main result experience.
- **Scanner** (`src/scanner/`): staged URL/policy checks, manual scan
  controller, typed results, and explicit blocked, review-required,
  permission-required, and failed states.
- **Policy registry** (`src/scanner/website-policy-registry.ts`): policy
  decisions include origin, category, page type, capabilities, access method,
  status, reason, and restrictions. Generic eligibility is evaluated only for
  the user-selected current HTTPS origin; no wildcard domain allowlist is
  stored. HTTP, private-looking routes, restricted hosts, and known
  marketplaces have explicit outcomes.
- **Generic adapter** (`src/adapters/generic-website-adapter.ts`): matches the
  exact origin bound to the current user-initiated scan and the `general-page`
  type. It supports page eligibility, bounded visible listing-card
  observations, internal metadata, structured business data, public business
  contacts, and validated social links. This is a generic adapter
  architecture, not a guarantee of compatibility or authorization for every
  page.
- **Content readers** (`src/content/`): the first reader checks origin,
  private/authentication indicators, and page-type marker without returning
  page title or content. Only after a second policy decision does the
  discovery reader re-check exact location and access signals, then read
  selected metadata, visible DOM text/anchors, whitelisted JSON-LD business
  properties, visible Microdata/RDFa business properties, and repeated visible
  card groups. Card reads are capped at 100 results, 2,000 text characters and
  20 links per card; hidden elements and nested duplicate card groups are
  excluded.
- **Discovery** (`src/discovery/`): normalizes metadata and structured
  observations; retains conflicting sources and merges duplicate evidence;
  validates contact values and social hostnames; and returns structured
  business fields with confidence and timestamps.
- **Lead discovery** (`src/leads/`): Zod-validates optional lead records,
  requires each record to have a valid visible web link, classifies relevant
  business/project/job cards, extracts public contact hints only in a business
  context, and deduplicates repeated records while merging evidence. The
  numeric score is a deterministic prioritization rubric, not AI or a
  conversion prediction. Contact-like text from cards without business
  context is redacted from returned descriptions and evidence.
- **Saved lead storage** (`src/data/`): a versioned Dexie/IndexedDB database
  stores only user-saved records. The repository validates records at its
  boundary, verifies source-host/platform identity, enforces a unique
  platform/profile key, and supports create/update/delete, search, filters,
  and sorting. Updates retain prior evidence and contact provenance, source
  URLs, original discovery/save times, and the strongest observed confidence;
  `lastSeenAt` and `updatedAt` track later scans and edits.
- **Dashboard** (`src/dashboard/`): reads saved records from IndexedDB with
  loading/error/empty states, edit and delete controls, search, category,
  opportunity and score filters, sorting, and counts from the real local
  database. Fictional demo records are no longer used.
- **CSV export** (`src/leads/lead-csv.ts`): exports saved records and preserves
  source URLs, contact provenance, evidence, confidence, and timestamps.
  CSV cells are escaped and formula-like text is neutralized.
- **Contacts** (`src/contacts/`): reuses the Phase 2B normalization,
  classification, validation, and deduplication helpers. Live generic scans
  return business contact hints only when public business context is
  established. A `Person` email/phone is considered only when nested in a
  business `ContactPoint` and visibly presented on the page; arbitrary
  person/profile data is not collected.
- **Marketplace policies**: Fiverr, Upwork, Freelancer.com, Bikroy, 99designs,
  and PeoplePerHour are review-required. No marketplace content reader or
  adapter is enabled. Site policy must be reviewed before any marketplace
  capability is added.
- **Manifest V3**: permissions are `activeTab` and `scripting`; there are
  no `host_permissions`, optional host permissions, or
  website content-script match patterns.

## Scan and policy flow

1. The user manually selects **Scan Current Page**.
2. The controller reads the active tab URL, rejects malformed/credentialed or
   non-web URLs, and evaluates policy before any injection.
3. HTTP pages, known marketplace hosts, restricted hosts, and
   account/authentication-like routes stop before page readers run.
4. A generic HTTPS origin receives only the `page-eligibility` capability.
   The selected adapter is checked against that exact origin and requested
   capability before the eligibility reader is injected.
5. The eligibility reader checks origin, private/authentication indicators,
   and page-type marker. It does not return the title or page content.
6. Policy is evaluated again. Only a public-looking `general-page` receives
   metadata, visible-information, structured-data, and public-contact
   capabilities.
7. The discovery reader rechecks origin, exact page location, authentication
   signals, and page type before collecting selected metadata, visible text,
   visible anchors, whitelisted JSON-LD business properties, and visible
   Microdata/RDFa business properties and bounded repeated card groups.
8. The lead engine validates each card and target link independently,
   classifies only relevant business/service opportunity signals, extracts
   business contacts only when business context exists, and deduplicates by
   source/listing URL. Evidence from duplicate records is merged.
9. The popup renders separate returned lead records and explains score
   criteria. It does not show demo records as scan results or claim an AI
   model was called.
10. The user may explicitly save a result. The repository validates its
    platform/source/profile identity, then creates or updates the local record.
    No scan result is persisted automatically.

If the page changes origin/location, looks private or authenticated, declares
an unsupported page type, or cannot be read safely, the scan returns an
explicit non-success result and no visible page fields. Marketplace policies
are checked before the generic adapter and never fall through to generic
observation.

## Security and policy boundaries

- User initiation and `activeTab` do not override site terms, authentication,
  access controls, or laws. Scan only pages for which observation is
  authorized.
- Generic policy is not a blanket host allowlist or a certification that an
  unknown site permits automated access. It grants only a limited,
  same-origin, read-only observation after page eligibility checks.
- HTTP, browser-internal/file URLs, URL credentials, and known private routes
  do not reach the page readers. Detected password forms or sign-out/account
  controls block page information. Private-route checks also cover member,
  order, portal, workspace, and private path segments; account-switching and
  user/member-menu controls are treated as authentication indicators.
- These page-context checks are conservative heuristics, not proof of public
  access. If a context is ambiguous, add a reviewed policy/adapter or keep it
  unsupported; do not inspect private account data.
- No cookies, local/session storage, arbitrary script contents, embedded
  non-JSON-LD payloads, network/API responses, hidden form values, or full HTML
  are read. Only `application/ld+json` is parsed, and only whitelisted
  business-related properties are returned.
- No crawling, external-link following, automatic background scans, backend
  scraping, or external data transfer is implemented.
- Visible contact hints come from visible body text and relevant visible
  `mailto:`/`tel:` or public social/business anchors. Structured contact hints
  come from supported Organization/LocalBusiness/ProfessionalService business
  context (including ContactPoint). Obfuscated, private, or unsupported values
  are excluded.
- No marketplace extraction is enabled. The registered marketplace list is
  intentionally explicit; unknown sites receive only the limited generic
  policy and are not represented as platform-supported.
- The previous Vercel test origin is no longer a product allowlist. It can be
  used as a generic HTTPS test origin only and has no special product role.

## Provenance and data model

Each lead retains a stable identifier, platform/source name, source and
profile/project URLs, optional business/opportunity fields, optional public
contacts, category, opportunity classification, score reasons, evidence,
confidence, deduplication key, and discovery timestamp. Missing contacts are
shown as “Not publicly available” and are never fabricated. Evidence confidence
is a bounded structural heuristic, not a calibrated probability.

The score is calculated from explicit rules: service evidence (+30), explicit
project/buyer/hiring intent (+25), a stated budget (+15), business context
(+10), a visible listing link (+10), and a public business contact (+10), then
capped at 100. Each applied rule is rendered in the card. It is not AI and does
not establish verified intent or expected conversion.

Saved records add local lifecycle timestamps (`savedAt`, `lastSeenAt`, and
`updatedAt`) and retain the original discovery time. Repeated saves merge
deduplicated evidence and contact provenance, retain all observed source page
URLs, and keep the strongest recorded evidence confidence. The database is
isolated to the extension's IndexedDB origin and does not require Chrome's
`storage` permission.

## Extending the architecture

For each new page family or platform:

1. Review the exact public/access context and site-specific restrictions.
2. Add a narrow policy rule and explicit capabilities; preserve the generic
   adapter's public-context checks and data boundaries.
3. Add an adapter with explicit origin matching, page types, and capabilities.
4. Add sanitized fixtures for supported, blocked, private, missing, and
   changed-layout cases.
5. Test policy denial before injection, origin/page consistency, permissions,
   and field provenance.
6. Perform real browser validation only after authorization and policy review.

Live Chrome extension browser validation and all platform-specific marketplace
adapters remain future work. Fiverr, Upwork, Freelancer.com,
Bikroy, 99designs, and PeoplePerHour are explicitly review-required; no
marketplace extraction is enabled.
