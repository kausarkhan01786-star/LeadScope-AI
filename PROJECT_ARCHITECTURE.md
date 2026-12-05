# LeadScope AI architecture

LeadScope AI is a local-first Universal Website & Marketplace Lead
Intelligence Chrome Extension. Phase 3A establishes an extensible, manual
website-observation architecture. It is not universal production support:
each additional page type or extraction capability requires separate
implementation and policy review.

## Current implementation

- **Popup** (`src/popup/`): user-triggered scan action, active-page status,
  policy explanation, supported capabilities, and provenance-aware observed
  page information. Demo leads remain visibly labeled preview data.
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
  type. It supports eligibility, page metadata, and visible-page-information
  capabilities. It returns page description and visible headings with source
  provenance; it does not extract contact or marketplace data.
- **Content readers** (`src/content/`): the first reader checks origin,
  private/authentication indicators, and page-type marker without returning
  page title or content. Only after a second policy decision does a separate
  reader return page title, description metadata, and visible headings. Both
  readers re-check the page location and private
  context. The contact-specific reader is not called by the live generic
  scanner.
- **Contacts** (`src/contacts/`): Phase 2B visible-contact parsing and
  provenance remain as an isolated, fixture-tested module. It is not enabled
  for live pages in Phase 3A.
- **Marketplace policies**: Fiverr, Upwork, Freelancer.com, 99designs, and
  PeoplePerHour are review-required. No marketplace content reader or adapter
  is enabled. Site policy must be reviewed before any marketplace capability
  is added.
- **Dashboard and storage**: dashboard records are fictional in-memory demo
  data. No production lead persistence, scoring, AI analysis, or CSV export
  is implemented.
- **Manifest V3**: permissions remain `activeTab`, `scripting`, and
  `storage`; there are no `host_permissions`, optional host permissions, or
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
   and page-type marker. It does not return the title, visible headings, or
   page description.
6. Policy is evaluated again. Only a public-looking `general-page` receives
   `page-metadata` and `visible-page-information`.
7. The visible information reader rechecks origin, exact page location,
   authentication signals, and page type before returning limited metadata
   and visible headings. It does not read full    body text or collect anchor URLs.
8. The adapter returns fields with source URL, visibility, method, and adapter
   provenance. The popup displays the policy result and only those returned
   fields.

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
  controls block page information.
- These page-context checks are conservative heuristics, not proof of public
  access. If a context is ambiguous, add a reviewed policy/adapter or keep it
  unsupported; do not inspect private account data.
- No cookies, local/session storage, scripts, embedded JSON, network/API
  responses, hidden form values, or full HTML are read by the generic scanner.
- No crawling, external-link following, automatic background scans, backend
  scraping, or external data transfer is implemented.
- No marketplace extraction is enabled. The registered marketplace list is
  intentionally explicit; unknown sites receive only the limited generic
  policy and are not represented as platform-supported.
- The previous Vercel test origin is no longer a product allowlist. It can be
  used as a generic HTTPS fixture origin only; live contact extraction is not
  connected.

## Provenance and data model

Generic observed fields include a name/value, normalized scan source URL,
`public-visible` or `public-metadata` visibility, extraction method, and
adapter ID. Scan provenance records the manual initiation, `activeTab` access
method, policy ID/status, adapter/version, page-type source, and timestamp.
No contact confidence or lead score is generated by this phase.

The Phase 2B contact extractor retains its own richer field provenance
(classification, confidence, extraction time, and source). Those types and
tests do not imply that contact extraction is enabled for live generic pages.
Missing information is not fabricated.

## Extending the architecture

For each new page family or platform:

1. Review the exact public/access context and site-specific restrictions.
2. Add a narrow policy rule and explicit capabilities; preserve generic
   behavior only for its limited metadata/heading scope.
3. Add an adapter with explicit origin matching, page types, and capabilities.
4. Add sanitized fixtures for supported, blocked, private, missing, and
   changed-layout cases.
5. Test policy denial before injection, origin/page consistency, permissions,
   and field provenance.
6. Perform real browser validation only after authorization and policy review.

Marketplace listing interpretation, buyer/seller classification, contact
discovery, social association, lead scoring, Dexie repositories, and CSV export
remain separate future modules.
