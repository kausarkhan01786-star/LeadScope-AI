# LeadScope AI architecture

LeadScope AI is a local-first, marketplace-first, website-agnostic lead
intelligence Chrome Extension. Its target sources include freelance
marketplaces, job marketplaces, business directories, and general business
websites. The platform list is extensible, but support is explicit and
page-specific: the product must never imply that every site or every page can
be scanned.

## Current implementation

Phases 2A and 2B add a policy-gated scanner foundation and a fixture-tested
contact extractor, not a production website/marketplace extractor:

- The popup scan action is manual. `runManualScan` resolves the active tab's
  host against the policy registry before page injection.
- Only the exact reserved test host `demo.leadscope.test` is `Supported`. Its
  generic test adapter accepts `business-page` and `contact-page`, and reports
  metadata only: page title, sanitized source URL, domain, and page type.
- The content reader checks the expected hostname and reads only `document.title`
  and a test page-type meta marker. It does not read body text, links, or
  contact details. All `extractedFields` are currently empty.
- `src/contacts/` contains reusable email, phone, business website, social-link,
  business-name, and classification logic. Local fixtures verify visible-only
  handling and field-level provenance. The contact reader is separately gated
  by both policy and adapter capability.
- No owner-controlled real test domain is approved. The policy grants only
  `page-metadata`, and the approved test adapter declares only that capability;
  therefore live contact extraction is disabled and the popup reports contact
  fields as unavailable. Contact extraction tests use local fixture snapshots.
- Fiverr, Upwork, Freelancer.com, and 99designs are marked `Requires
  Authorization` as an internal block because no access approval is recorded;
  this is not a claim about each site's actual login or Terms of Service
  requirements. A reserved restricted test host exercises the `Restricted`
  status. Unknown domains default to `Unsupported`.
- Unsupported, restricted, and authorization-pending domains are rejected
  before the content reader is invoked. No links are followed and no other
  pages are scanned.
- Local fixture tests cover an approved business page, a page with visible and
  hidden contact examples, an unsupported host, and a restricted host.
- The dashboard remains backed by fictional in-memory demo records. Save and
  theme controls are session-only. No lead scoring, AI, live contact
  extraction, or persistent storage exists.
- The Manifest V3 permissions remain `activeTab`, `scripting`, and `storage`;
  there are no host permissions or registered content scripts.

## Architecture gaps to close before scanning

1. **Real platform approvals:** Priority marketplaces remain blocked until a
   current policy/access review and required authorization are documented.
   The test policy entry is not production approval.
2. **Production page detection:** The page-type marker is test-fixture-only.
   Each production adapter still needs a reviewed, page-specific detector.
3. **Production extraction validation:** Contact parsing is implemented for
   local fixtures with typed provenance, but it is not enabled for live
   websites. Zod schemas and a reviewed, owner-controlled test domain are
   still needed before enabling production extraction.
4. **Policy audit trail:** The registry contains conservative runtime gates,
   but there is no maintained review source/date record or approval workflow.
5. **Intelligence and persistence:** Classification, explainable scoring,
   Dexie repositories, and CSV export are not implemented. Existing demo
   scores are UI fixtures, not a scoring model.

The earlier generic “page snapshot” roadmap wording was too broad. A snapshot
is only an input mechanism; it is not evidence that a site is supported or that
its content may be processed. `activeTab` provides temporary user-initiated
access in eligible contexts, not blanket access or a waiver of site rules.

## Target module boundaries

- **Popup** (`src/popup/`): explicit user action, active-tab context, permission
  explanation, and honest scan status.
- **Background** (`src/background/`): scan orchestration, policy/capability
  preflight, message validation, and communication with a content script.
- **Content** (`src/content/`): metadata reader is restricted to the approved
  test host. A separate contact reader collects rendered visible text,
  headings, and visible public anchors only; the scanner invokes it only when
  both policy and adapter explicitly allow `public-business-contacts`.
  Current policy enables no such live capability.
- **Scanner** (`src/scanner/`): current policy lookup, manual scan controller,
  result types, and explicit outcomes. Future work adds production page
  detection and validated observations.
- **Adapters** (`src/adapters/`): current static registry and metadata-only
  test adapter. Future marketplace-specific adapters own approved hosts,
  page-type semantics, selectors, and capabilities.
- **Intelligence** (`src/intelligence/`): classify buyer, seller, freelancer,
  employer, business, and opportunity only when evidence supports the
  classification; calculate explainable scores separately from extraction
  confidence.
- **Contacts** (`src/contacts/`): fixture-tested extraction and classification
  for visible public business contact details, with field-level provenance.
  Live access remains disabled until a test domain and capability are
  explicitly approved. Absent or inaccessible details remain unavailable.
- **Data repositories** (`src/data/repositories/`): versioned Dexie schema,
  migrations, and local repositories, isolated from UI and adapters.
- **Export** (`src/export/`): CSV serialization from reviewed local records,
  with correct escaping and source/provenance fields where appropriate.
- **Shared** (`src/shared/`): domain schemas, adapter/result contracts, and UI
  components. Demo fixtures remain separate from production data.

## Scan and adapter flow

The intended production flow is deliberately fail-closed. Phase 2A implements
manual request, policy preflight, test-host metadata capture, adapter
selection, and unsupported/blocked outcomes. Phase 2B adds a visible-only
contact reader and parser, but no current policy enables that reader for live
pages; fixture tests exercise the extraction logic.

1. The user explicitly requests a scan for the current tab.
2. Check tab eligibility, granted access, adapter support, and the platform's
   reviewed access policy before reading page content.
3. Detect the normalized hostname against an explicit platform registry; do
   not use substring matching or silently select a generic fallback.
4. Detect a supported page type, such as a job post, project listing, buyer
   request, freelancer profile, business profile, or directory listing.
5. Select an adapter that explicitly declares that host, page type, access
   method, and extraction capabilities.
6. Read only the metadata or permitted visible fields explicitly allowed by
   both the policy and selected adapter. The current live path reads only page
   metadata; contact extraction is fixture-only.
7. Return a result with source URL, domain, page type, scan status, contact
   classification, and per-field source, extraction method, visibility,
   confidence, and timestamp.
8. Validate and normalize observations. Run lead scoring only as a separate,
   explainable step; require user review before any future save.

Every adapter must declare its supported page types and capabilities (for
example: visible listing text, requirements/skills, explicitly stated budget
or deadline, public business contact, and social links). Capabilities are
opt-in and independently policy-reviewed; an adapter that can parse a listing
must not implicitly gain contact-extraction capability.

The scan result contract must distinguish at least:

- supported result (including partial observations and unavailable fields)
- unsupported platform
- unsupported page type
- permission or user action required
- policy review required / access method not approved
- page unavailable or unreadable
- extraction/validation failure

Unsupported or unreviewed sources must not fall through to a success-shaped
generic result.

## Generic versus platform-specific work

**Suitable for shared infrastructure:** user-triggered scan lifecycle;
permission checks; safe host normalization; adapter registry and capability
preflight; typed unsupported/error results; page URL and timestamp capture;
Zod validation; provenance wrappers; unknown/unavailable field states; local
repositories; review UI; and CSV serialization.

A generic website adapter may support only clearly generic, user-visible
metadata (such as page title and canonical URL) and limited visible-content
patterns that have been explicitly approved. It must be conservative and
return unsupported when it cannot identify a relevant page or field reliably.
“Generic” must not mean scanning arbitrary page text and guessing its meaning.

**Requires a platform/page-specific adapter:** marketplace host and route
semantics; job/project/buyer-request/profile page detection; names and role
meaning; requirements and skill sections; budget/deadline interpretation;
business classification signals; and the relationship between a listing and
its author/client. These vary by platform, page type, localization, and UI
version.

**Requires additional policy/access review:** public email/phone discovery,
social-link association, authenticated marketplace pages, official API use,
and any additional host permission. Publicly visible information is not
automatically permitted for automated collection. Review the current terms and
permitted access method separately for every platform and capability. If
approval or access is uncertain, disable that capability and report why.

## Data, provenance, and confidence

Model each extracted field as an observation rather than a bare value. The
Phase 2B contact type includes the field type/value, normalized value where
applicable, source URL, extraction method, `public-visible` visibility,
confidence, extraction timestamp, and contact classification. Empty groups
remain explicitly `not-available`. Never synthesize a contact, budget,
deadline, skill, or identity to fill a gap.

Keep three concepts separate:

- **Observed value:** content explicitly present in an allowed source.
- **Extraction confidence:** confidence that the adapter read the observed
  value correctly.
- **Lead score/classification:** an interpretation of evidence, with its own
  explanation and confidence. It is not a fact extracted from the website.

Store only the minimum permitted data needed for the user's lead workflow.
Preserve the originating URL and field provenance through review, local
persistence, and export. Avoid retaining full-page snapshots by default.

## Compliance, privacy, and permissions

- Review the current Terms of Service, API rules, and permitted access method
  for each platform and page/capability combination before enabling it.
- Prefer official APIs when available and approved. Do not assume API access,
  scrape restrictions, or authentication requirements; record the reviewed
  source and date in the platform support matrix.
- Manual, user-triggered access is the default, but user initiation does not
  override terms, authentication, or access restrictions.
- Never bypass authentication, CAPTCHA, access controls, or rate limits; never
  retrieve hidden/private personal information.
- Keep the current minimal permissions until a specific approved adapter
  requires more. Prefer `activeTab` for a user-initiated flow; add only narrow,
  justified optional host access after review and user consent. Never add
  broad host permissions as a shortcut.
- Store data locally. No accounts, subscriptions, payment flows, or cloud
  services are in scope.

## Validation and testing approach

Use sanitized, locally stored HTML fixtures for each supported platform/page
type and for unsupported/changed layouts. Test permission denial, policy
unreviewed, inaccessible pages, missing fields, malformed values, and adapter
version drift. Browser tests against a real platform are only appropriate after
the access method has been reviewed and the target page is permitted. Tests
must assert honest unsupported outcomes as well as successful extraction.
