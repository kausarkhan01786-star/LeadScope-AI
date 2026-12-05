# LeadScope AI

**AI-Powered Client Intelligence**

LeadScope AI is a local-first **Universal Website & Marketplace Lead
Intelligence** Chrome Extension. Phase 3A replaces the former single-Vercel
test-site restriction with an extensible, capability-based scanner foundation.
It supports only user-triggered, read-only observation of limited information
on eligible HTTPS pages; this does not make every website or page supported or
authorized.

The current generic adapter can report a page title, public metadata
description, and visible headings. It does not collect
contacts, marketplace listings, or account data. Fiverr, Upwork,
Freelancer.com, 99designs, and PeoplePerHour remain review-required with no
page reader injected. Authentication/private-route signals, unsupported page
types, HTTP pages, malformed URLs, and protected browser pages fail safely.
No crawling, link following, network requests, or external data transfer is
performed.

The contact extractor remains an isolated, fixture-tested module; it is not
connected to the generic live scanner. Dashboard leads and scores are
fictional interface-preview data and are not scan results.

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
page metadata or visible headings.

## Policy and supported scope

- Generic policy is evaluated for the user's current HTTPS origin; there is
  no wildcard host allowlist or global host permission.
- A first-stage policy permits only an eligibility probe. If the context
  passes, the generic adapter is limited to page metadata and visible
  headings.
- HTTP pages, account/authentication-like routes, visible password forms,
  visible sign-out/account controls, and non-generic page-type markers are
  blocked or require review before broader page information is read.
- A lack of detected authentication signals is only a public-looking
  candidate, not proof that a page is public or that automated observation is
  permitted. Do not scan pages unless you are authorized and the site's rules
  permit it.
- Known marketplace hosts (Fiverr, Upwork, Freelancer.com, 99designs, and
  PeoplePerHour) are review-required. No marketplace adapter or extraction is
  enabled.
- The previous `v0-compute-11.vercel.app` live-contact test approval is no
  longer a production policy. Vercel pages are treated like other generic
  HTTPS origins; the Phase 3A adapter does not extract contacts.

To add a site-specific adapter, first review the site's access requirements
and the exact page/capability. Add a narrow policy rule and adapter with
explicit page types and capabilities, sanitized fixtures, provenance tests,
and documented restrictions. Do not infer approval from a domain pattern or
from data being visible.

## Project status

Implemented: MV3 foundation, manual active-tab scanning, staged policy checks,
generic page metadata/heading observation, and isolated fixture-based contact
extraction tests.

Not implemented: marketplace extraction, live contact extraction, lead
classification/scoring, AI, IndexedDB persistence, CSV export, crawling, or
cloud services. See [PROJECT_ARCHITECTURE.md](./PROJECT_ARCHITECTURE.md) and
[DEVELOPMENT_ROADMAP.md](./DEVELOPMENT_ROADMAP.md).
