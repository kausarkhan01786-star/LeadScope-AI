# LeadScope AI architecture

LeadScope AI is a local-first Universal Website & Marketplace Lead
Intelligence Chrome Extension. Phases 3A and 3B provide an extensible,
manual website-discovery architecture. It is not universal production
support: each additional page type or marketplace capability requires separate
implementation and policy review.

## Current implementation

- **Popup** (`src/popup/`): user-triggered scan action, active-page status,
  policy explanation, supported capabilities, discovered metadata, structured
  business fields, public contact hints, provenance, and confidence. Demo leads
  remain visibly labeled preview data.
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
  type. It supports page eligibility, metadata, visible information, structured
  business data, public business contacts, and validated social links. This is
  a generic adapter architecture, not a guarantee of compatibility or
  authorization for every page.
- **Content readers** (`src/content/`): the first reader checks origin,
  private/authentication indicators, and page-type marker without returning
  page title or content. Only after a second policy decision does the
  discovery reader re-check exact location and access signals, then read
  selected metadata, visible DOM text/anchors, whitelisted JSON-LD business
  properties, and visible Microdata/RDFa business properties.
- **Discovery** (`src/discovery/`): normalizes metadata and structured
  observations; retains conflicting sources and merges duplicate evidence;
  validates contact values and social hostnames; and returns structured
  business fields with confidence and timestamps.
- **Contacts** (`src/contacts/`): reuses the Phase 2B normalization,
  classification, validation, and deduplication helpers. Live generic scans
  return business contact hints only when public business context is
  established. A `Person` email/phone is considered only when nested in a
  business `ContactPoint` and visibly presented on the page; arbitrary
  person/profile data is not collected.
- **Marketplace policies**: Fiverr, Upwork, Freelancer.com, 99designs, and
  PeoplePerHour are review-required. No marketplace content reader or adapter
  is enabled. Site policy must be reviewed before any marketplace capability
  is added.
- **Dashboard and storage**: dashboard records are fictional in-memory demo
  data. No production lead persistence, scoring, AI analysis, or CSV export
  is implemented.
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
   Microdata/RDFa business properties.
8. The adapter normalizes observations, validates contact values, retains
   field-level evidence, deduplicates without discarding distinct sources, and
   returns confidence/timestamps. The popup renders only returned data.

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

Each metadata, structured, and contact value retains its normalized value
where applicable, source type/location, evidence reference, source URL,
confidence, and discovery timestamp. Contact fields also retain extraction
method, visibility, classification, and social platform where applicable.
Evidence and confidence describe where a value was found; they are not
verification or intent scores. Conflicting metadata is retained as separate
fields. Missing values are shown as unavailable and are never fabricated.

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

Marketplace listing interpretation, buyer/seller classification, lead
scoring, Dexie repositories, and CSV export remain separate future modules.
