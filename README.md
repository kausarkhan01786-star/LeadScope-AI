# LeadScope AI

**AI-Powered Client Intelligence**

LeadScope AI is a local-first **Universal Website & Marketplace Lead
Intelligence** Chrome Extension. Its generic scanner is user-triggered,
read-only, and limited to eligible HTTPS pages. It discovers approved page
metadata, visible page information, public business contact hints, and
whitelisted business-related structured data. This extensible architecture
does not make every website/page supported or authorize automated observation.

The scanner reads visible text and relevant visible anchors, selected metadata,
JSON-LD business properties, and visible Microdata/RDFa business properties.
It preserves field-level source evidence and conservative confidence, and does
not invent missing information. It does not crawl, follow links, make network
requests, inspect private account data, or transfer page data externally.
Fiverr, Upwork, Freelancer.com, 99designs, and PeoplePerHour remain
review-required with no marketplace reader injected. Authentication/private
signals, unsupported page types, HTTP pages, malformed URLs, and protected
browser pages fail safely.

The prior `v0-compute-11.vercel.app` test origin is not a production allowlist
or a special product dependency. Dashboard leads and scores remain clearly
labeled fictional interface-preview data and are not scan results.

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

The manifest retains only `activeTab`, `scripting`, and `storage`. It declares
no broad `host_permissions`, `optional_host_permissions`, or website
content-script matches. The scanner checks policy before injecting its
eligibility reader, then checks page context and origin again before reading
approved metadata, visible information, and business-related structured data.

## Policy and supported scope

- Generic policy is evaluated for the user's current HTTPS origin; there is
  no wildcard host allowlist or global host permission.
- A first-stage policy permits only an eligibility probe. If the context
  passes, the generic adapter can read page metadata, visible content and
  relevant anchors, whitelisted JSON-LD business properties, and visible
  Microdata/RDFa business properties.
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
- Known marketplace hosts (Fiverr, Upwork, Freelancer.com, 99designs, and
  PeoplePerHour) are review-required. No marketplace adapter or extraction is
  enabled.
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
generic metadata and page discovery, visible/structured public business
contact hints, evidence-aware deduplication, and deterministic fixture tests.

Not implemented: marketplace extraction/adapters, lead scoring, AI,
IndexedDB persistence, CSV export, crawling, or cloud services. Live browser
validation has not been performed as part of Phase 3B. See
[PROJECT_ARCHITECTURE.md](./PROJECT_ARCHITECTURE.md) and
[DEVELOPMENT_ROADMAP.md](./DEVELOPMENT_ROADMAP.md).
