# LeadScope AI

**AI-Powered Client Intelligence**

LeadScope AI is a personal-use, local-first Chrome Extension project focused
on marketplace-first lead intelligence. The current milestone provides the
Manifest V3 UI, a policy-gated scanner foundation, and a fixture-tested
contact extraction module. The reserved test domain remains metadata-only;
live contact extraction is disabled because no owner-controlled real test
domain has been approved. No marketplace extraction, intelligence analysis,
or lead persistence is implemented.

The popup shows the active website's hostname and page title when Chrome makes
them available. Its manual scan action checks the domain policy before reading
page title and a test-only page-type marker. It does not read contacts on any
live website: contact extraction is tested only against local fixtures until
an owner-controlled test domain and capability are approved. The dashboard
supports navigation, demo lead search and filters, in-session saved state, and
a session-only appearance preference.

## Requirements

- Node.js 20.19+ or 22.12+ (required by the installed Vite release)
- npm
- Google Chrome

## Setup

```sh
npm install
npm run dev
```

The development command starts Vite with CRXJS. For static validation and a
production extension bundle, run:

```sh
npm run typecheck
npm run build
```

The production build is written to `dist/`.

## Load the production extension in Chrome

1. Run `npm run build`.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode**.
4. Choose **Load unpacked** and select this project's `dist` folder.
5. Pin **LeadScope AI** from the Extensions menu to access its popup.

The manifest requests only `activeTab`, `scripting`, and `storage`; it does not
request broad host permissions. The extension has no content-script URL
matches, so no script runs on websites at install time.

All demo data is isolated in `src/shared/demo-data.ts` and remains in memory.
No demo profile represents a verified person, company, or contact.

The policy registry blocks unknown domains, restricts the reserved restricted
test host, and marks Fiverr, Upwork, Freelancer.com, and 99designs as requiring
authorization review. These marketplace statuses are internal safety gates,
not claims about the platforms' current terms or login requirements.

The reusable extractor processes only visible text, visible headings, and
visible public anchors supplied by an approved-page reader. Contact fields
include their source page, extraction method, visibility, confidence,
timestamp, and a conservative `business` / `individual` / `unknown`
classification. It never reads hidden form values, script contents, embedded
JSON, storage, cookies, or network responses.

## Enabling an owner-controlled test domain

No real test domain is approved in this checkout, so live contact extraction
must remain disabled. After the owner confirms control of a test domain and
authorizes its use:

1. Review the applicable site policy and access method for the specific page
   types and contact capabilities.
2. Add the exact hostname and only the approved page types/capabilities to
   `src/scanner/website-policy-registry.ts`.
3. Add an adapter whose declared host, page types, and capabilities match that
   policy. Keep `public-business-contacts` out of every other policy.
4. Add sanitized local fixtures for visible, missing, malformed, hidden, and
   unsupported cases. Re-run `npm test`, `npm run typecheck`, and `npm run build`.
5. Keep `activeTab`-based manual access; do not add broad host permissions or
   bypass a site's controls.

This does not approve any freelance marketplace or imply universal site
compatibility.

Run the local scanner and contact extraction fixture tests with:

```sh
npm test
```

See [PROJECT_ARCHITECTURE.md](./PROJECT_ARCHITECTURE.md) for module boundaries
and [DEVELOPMENT_ROADMAP.md](./DEVELOPMENT_ROADMAP.md) for future milestones.
