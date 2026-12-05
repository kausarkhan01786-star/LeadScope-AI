# Development roadmap

LeadScope AI is marketplace-first and website-agnostic, but support is
adapter- and page-type-specific. Phase 2A provides a manual, metadata-only
scanner foundation; Phase 2B adds fixture-tested contact extraction. No
owner-controlled real test domain is approved, so live contact extraction
remains disabled. Phases 0, 1, 2A, and 2B are complete. Further implementation
requires approval.

## Phase 0 — Project initialization (complete)

- React, strict TypeScript, Vite, CRXJS, Tailwind CSS, Lucide React, Dexie, and
  Zod foundation.
- Manifest V3 popup, dashboard, background, and content entry points.
- Minimal permissions: `activeTab`, `scripting`, and `storage`; no host
  permissions.

## Phase 1 — UI/UX preview (complete)

- Responsive popup and dashboard with reusable components.
- Fictional demo records, client-side search/filters, and session-only
  save/theme interactions.
- Scan control explains the test-only, metadata-only scanner scope.

## Phase 2 — Platform feasibility and policy matrix (required before production extraction)

Before enabling production extraction, review current Terms of Service,
official API availability/rules, authentication requirements, and permitted
access methods for every proposed platform and capability. Record the review
source/date and decision; do not infer permission from public visibility or
user initiation. The Phase 2A test-domain gate is not a substitute for this
review.

Start with the priority set:

- Fiverr
- Upwork
- Freelancer.com
- 99designs
- Other freelance marketplaces
- Job marketplaces
- Business directories
- General business websites

For each platform, classify each page type/capability as one of:
`approved-manual-access`, `official-api-only`, `authorization-required`,
`unsupported/blocked`, or `pending-review`. Select the first implementation
target only from a reviewed, permitted combination. If no target is approved,
stop at the matrix and ask for direction rather than building a workaround.

## Phase 2A — Scanner foundation (complete)

- Added typed website policies and explicit `Supported`, `Requires
  Authorization`, `Restricted`, and `Unsupported` statuses. Unknown hosts
  default to `Unsupported`; the four named marketplaces are blocked pending
  documented review/authorization.
- Added an adapter contract and registry. The generic adapter is approved only
  for the exact reserved test host `demo.leadscope.test` and declared test page
  types.
- Added a manual active-tab controller that checks host policy before script
  injection and returns typed results with source, status, adapter, policy, and
  timestamp provenance.
- The test content reader returns only the page title, URL/domain, and
  test-only page-type marker. It does not read page body, links, or contacts;
  the adapter returns an empty `extractedFields` list.
- Added local fixtures and tests for approved pages, public/hidden contact
  examples (not extracted), unsupported and restricted hosts, authorization
  blocks, unsupported page types, and non-HTTP tabs.
- Permissions remain `activeTab`, `scripting`, and `storage`; no host
  permissions, crawling, storage, scoring, or AI were added.

## Phase 2B — Safe contact extraction (complete; fixtures only)

- Added a reusable extractor for visible email addresses, visible `mailto:`
  and `tel:` anchors, formatted public phone numbers with phone evidence,
  explicitly labeled business website links, and validated LinkedIn, Facebook,
  Instagram, X/Twitter, and YouTube anchors.
- Business name uses a visible heading or non-generic page title. Missing
  fields remain `not-available`. Contacts are classified `business`,
  `individual`, or `unknown` using explicit page/text evidence rather than
  assuming every contact is a business contact.
- Extracted fields carry type, value, normalized value where applicable, page
  source URL, extraction method, `public-visible` visibility, confidence,
  timestamp, and classification.
- The content reader walks rendered text and visible headings/anchors only. It
  excludes hidden/ARIA-hidden elements, script/style/template content, hidden
  form values, storage, cookies, and network responses.
- Contact reading in the manual scan requires both policy and adapter approval.
  The existing reserved test host and adapter still allow `page-metadata`
  only, so real-site contact extraction is disabled. Local fixtures exercise
  the extractor; popup contact groups show `Not Available` and clearly state
  that live extraction is not enabled.
- No real owner-controlled test domain is currently approved. To add one,
  first document owner control and policy/access review, then add its exact
  hostname, approved page types, and contact capability to the policy and
  matching adapter. Keep marketplace policies blocked, retain `activeTab`,
  and add no broad host permissions.
- Added fixture coverage for email/phone validation, `mailto:`/`tel:`, social
  host checks, website identification, normalization/deduplication, hidden and
  script exclusion, missing values, blocked domains, malformed URLs, and
  contact classification.

## Phase 3 — Domain schema and adapter contract

- Extend the Phase 2A adapter contract with Zod-validated platform, page-type,
  lead, opportunity, and field-observation schemas before parsing live pages.
- Represent missing, not visible, unsupported, and not found as distinct
  states; never use fabricated values or ambiguous zeroes.
- Require every adapter to declare supported hosts, page types, capabilities,
  access method, policy-review status, and any required permission.
- Keep field-level source URL, visibility/access context, adapter/version,
  extraction method, timestamp, and confidence/provenance with each observation.
- Separate observed facts, extraction confidence, inferred classification, and
  lead score.

## Phase 4 — Production detection and honest outcomes

- Extend the Phase 2A user-triggered lifecycle using the least-permissive
  eligible access method for an approved production adapter.
- Detect reviewed hosts and page types only through registered detectors;
  replace the test-only metadata marker with page-specific detection.
- Retain explicit outcomes for unsupported platform/page, permission required,
  authorization required, unavailable page, and extraction failure.
- Test unsupported and denied cases as first-class outcomes.

## Phase 5 — Recommended first scanner milestone

Implement one **manual, read-only adapter for one reviewed marketplace and one
public opportunity/listing page type**. Choose the specific platform only
after Phase 2; do not assume that Fiverr buyer requests, Upwork jobs, or any
other named pages are accessible or permitted.

Scope the first slice to:

- Confirm the current tab is on the adapter's approved host and supported page
  type after explicit user action.
- Read only permitted, visible listing fields: title, description,
  requirements/skills, and budget/deadline only when explicitly stated.
- Return field-level provenance and honest unavailable states alongside the
  source URL and adapter/page metadata.
- Return an explicit unsupported/policy/permission result for every other
  host, page type, or access state.
- Validate against sanitized local fixtures; use a real browser page only
  after its access method has been reviewed.

Keep contact discovery separate from this listing scanner milestone; the
Phase 2B contact capability remains independently gated and disabled for live
sites until approval. Do **not** include broad crawling, automatic page runs,
classification, AI, persistence, or export here. Acceptance requires fixture
tests for supported, missing-field, changed-layout, and unsupported cases plus
a manual browser smoke test on the reviewed target.

## Phase 6 — Expand marketplace and website adapters incrementally

- Add one reviewed platform/page-type combination at a time.
- Begin with freelance/job opportunity pages, then profiles and business pages
  only when their semantics and access are reviewed.
- Add a conservative generic business-page adapter for common visible metadata
  only; it must return unsupported rather than guess when field meaning is
  ambiguous.
- Track adapter coverage and policy review separately. A platform's adapter
  must not imply all its pages or capabilities are supported.

## Phase 7 — Public contact and social-link capability

- Expand the Phase 2B fixture-only capability to a real domain only after
  explicit owner control and current policy/access approval are recorded.
- Keep public business email/phone and social-link extraction separately gated
  from listing scans; require visible/public provenance and field-level
  evidence, and exclude hidden/private personal details.
- Leave absent, inaccessible, or ambiguous information unavailable. Do not
  enable any marketplace contacts without a separate platform review.

## Phase 8 — Classification and explainable lead scoring

- Add evidence-based buyer/seller/freelancer/employer/business classifications
  with an explicit unknown state.
- Start with transparent deterministic scoring from normalized, observed
  signals; explain each contribution and keep score confidence distinct from
  extraction confidence.
- Do not describe scores as verified intent or certainty.
- Consider AI only as a separately approved follow-up, after local-first
  privacy, data handling, and model execution decisions are made.

## Phase 9 — Local lead storage and review

- Add a versioned Dexie schema, migrations, repository tests, and explicit
  user-reviewed save/update/delete flows.
- Store only permitted, necessary data and retain source/provenance through
  edits and re-review.
- Keep all records local; no cloud sync or account system.

## Phase 10 — CSV export

- Export only user-selected/reviewed records.
- Escape CSV values safely, preserve useful provenance, and clearly represent
  unavailable values.
- Test round-trip edge cases such as commas, quotes, and newlines.

## Release gates

- No platform/capability ships without a documented access/policy decision.
- No adapter reports success for unsupported pages or unverified extraction.
- No hidden/private collection, authentication/CAPTCHA/access-control bypass,
  or rate-limit evasion.
- No broad host permissions. Any permission expansion requires a specific
  reviewed adapter need and explicit user consent.
- No production use of demo fixtures.
