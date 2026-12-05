# LeadScope AI

**AI-Powered Client Intelligence**

LeadScope AI is a local-first **Client & Lead Discovery** Chrome Extension.
Its primary workflow is a manual, read-only scan of the active eligible HTTPS
page to identify multiple visible, linked business listings and web-service
opportunities as separate lead records. It does not treat the whole website as
one lead. This generic foundation does not make every website/page supported
or authorize automated observation.

Repeated visible card groups are bounded to 100 cards, 2,000 text characters
and 20 links per card. Lead extraction requires a relevant business or
web-service signal and a valid profile/project link. Public business contacts
are extracted only from business-context cards. Each lead retains visible
evidence, source URL, timestamp, a deterministic category, and an explainable
rule-based score; no AI model is called and the score is not a prediction.
Links must be credential-free HTTP(S) URLs, and contact-like text from cards
without business context is omitted from returned descriptions and evidence.
Metadata and structured data remain available internally but are no longer
the main popup results.

The scanner does not crawl, follow links, make network requests, inspect
private account data, or transfer page data externally. Fiverr, Upwork,
Freelancer.com, Bikroy, 99designs, and PeoplePerHour remain review-required
with no marketplace reader injected. Authentication/private signals,
unsupported page types, HTTP pages, malformed URLs, and protected browser
pages fail safely.

The prior `v0-compute-11.vercel.app` test origin is not a production allowlist
or a special product dependency. Scan results remain temporary until a user
chooses to save an individual lead. Saved leads are stored locally in
versioned IndexedDB through Dexie; the dashboard reads only those saved
records, with no demo data mixed into production results.

## Requirements and setup

- Node.js 20.19+ or 22.12+
- npm
- Google Chrome

```sh
npm install
npm run dev
```

## Verification

```sh
npm test
npm run typecheck
npm run build
npm run test:manifest
```

The production extension is written to `dist/`. `test:manifest` checks the
generated Manifest V3 permissions after a build.

## Load the extension in Chrome

1. Run `npm run build`.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Choose **Load unpacked** and select this project's `dist` folder.
5. Pin LeadScope AI from Chrome's Extensions menu.
6. Open an HTTPS page that you are permitted to inspect and manually select
   **Scan Current Page** in the popup.

The popup shows separate lead cards from repeated visible page items. Search,
category filters, and sorting apply only to the current scan. Results are
temporary until individually saved. A saved lead can be updated from a later
scan, edited, or removed in the dashboard. The dashboard supports search,
category/opportunity/score filters, sorting, and CSV export. Stored records
retain source URLs, evidence, confidence, and discovery/save/update timestamps.
Do not treat visible data, classifications, or scores as independently
verified.

Dexie uses the extension's IndexedDB origin; no additional Chrome permission
is needed for local database access. `npm test` includes deterministic
repository tests for duplicate handling, CRUD, filtering, CSV escaping, and
closing/reopening the IndexedDB database. Those tests are not a live Chrome
extension browser test.

The manifest retains only `activeTab` and `scripting`. It declares no broad
`host_permissions`, `optional_host_permissions`, or website
content-script matches. The scanner checks policy before injecting its
eligibility reader, then checks page context and origin again before reading
approved metadata, visible information, and business-related structured data.

## Policy and supported scope

- Generic policy is evaluated for the user's current HTTPS origin; there is
  no wildcard host allowlist or global host permission.
- A first-stage policy permits only an eligibility probe. If the context
  passes, the generic adapter can read bounded repeated visible card groups,
  visible content and relevant anchors, plus whitelisted JSON-LD, Microdata,
  and RDFa business properties. Metadata is retained for internal context,
  not displayed as the primary result.
- Each candidate card is validated independently and deduplicated by its
  same-origin profile/project URL when available. External links are recorded
  only as visible source evidence; they are never followed.
- The displayed score uses explicit deterministic evidence weights: service
  signal (+30), explicit project/buyer/hiring intent (+25), stated budget
  (+15), business context (+10), visible profile/project link (+10), and
  public business contact (+10), capped at 100. Evidence confidence is a
  separate structural heuristic, capped at 90%; neither value is AI output or
  a probability of conversion.
- HTTP pages, account/authentication-like routes, visible password forms,
  visible sign-out/account controls, and non-generic page-type markers are
  blocked or require review before broader page information is read.
- A lack of detected authentication signals is only a public-looking
  candidate, not proof that a page is public or that automated observation is
  permitted. Scan only pages you are authorized to inspect and where the
  website's rules permit it.
- Public business emails and phone numbers are accepted only from visible page
  text/visible `mailto:` or `tel:` anchors, or supported business structured
  data. Social URLs must resolve to known social-platform hostnames. A
  `Person` email/phone is considered only when nested in a business
  `ContactPoint` and visibly presented on the page.
- Every discovered value retains its source location, evidence reference,
  timestamp, and confidence. Structured data is publisher-provided and not
  independently verified; conflicting values remain distinct by source.
- Known marketplace hosts (Fiverr, Upwork, Freelancer.com, Bikroy, 99designs,
  and PeoplePerHour) are review-required. No marketplace adapter or extraction
  is enabled.
- The previous `v0-compute-11.vercel.app` live-contact test approval is no
  longer a production policy. Vercel pages are treated like other generic
  HTTPS origins; no domain has a special production allowlist.

To add a site-specific adapter, first review the site's access requirements
and the exact page/capability. Add a narrow policy rule and adapter with
explicit page types and capabilities, sanitized fixtures, provenance tests,
and documented restrictions. Do not infer approval from a domain pattern or
from data being visible.

## Project status

Implemented: MV3 foundation, manual active-tab scanning, staged policy checks,
generic repeated-card discovery, individual lead records, deterministic
business/project/job classification, explainable rule-based prioritization,
business-context public contact hints, evidence-aware deduplication,
deterministic fixture tests, Dexie-backed saved leads, duplicate-safe
save/update/delete, dashboard management, saved-record search/filter/sort,
and CSV export.

Not implemented: marketplace extraction/adapters, AI classification, crawling,
or cloud services. The multi-card and repository tests use deterministic
fixtures; a live Chrome extension scan and popup/dashboard reload test have not
been performed. See
[PROJECT_ARCHITECTURE.md](./PROJECT_ARCHITECTURE.md) and
[DEVELOPMENT_ROADMAP.md](./DEVELOPMENT_ROADMAP.md).
