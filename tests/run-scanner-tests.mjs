import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'

const server = await createServer({
  appType: 'custom',
  configFile: false,
  logLevel: 'error',
  server: { middlewareMode: true },
})

const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
const originalLocation = Object.getOwnPropertyDescriptor(globalThis, 'location')
let readPageEligibility
let readPageDiscoverySnapshot

function restoreGlobal(name, descriptor) {
  if (descriptor) {
    Object.defineProperty(globalThis, name, descriptor)
  } else {
    Reflect.deleteProperty(globalThis, name)
  }
}

async function loadFixture(filename) {
  return JSON.parse(
    await readFile(new URL(`./fixtures/${filename}`, import.meta.url), 'utf8'),
  )
}

function mockElement(tagName, text = '', content = '', hidden = false, attributes = {}) {
  return {
    tagName: tagName.toUpperCase(),
    innerText: text,
    content,
    parentElement: null,
    hasAttribute(name) {
      return (hidden && name === 'hidden') || Object.hasOwn(attributes, name)
    },
    getAttribute(name) {
      if (hidden && name === 'aria-hidden') {
        return 'true'
      }
      return attributes[name] ?? null
    },
    getClientRects() {
      return hidden ? [] : [{}]
    },
  }
}

function mockDocument(fixture) {
  const headings = [
    ...fixture.headings.map((heading) => mockElement('h2', heading)),
    ...(fixture.hiddenHeadings ?? []).map((heading) =>
      mockElement('h2', heading, '', true)),
  ]
  const links = fixture.visibleLinks.map((text) => mockElement('a', text))
  const controls = [
    ...links,
    ...(fixture.authenticatedControls ?? []).map((label) =>
      mockElement('button', label)),
  ]
  const passwordFields = fixture.passwordField
    ? [mockElement('input')]
    : []
  const metadata = new Map([
    ['meta[name="description"]', fixture.pageDescription ?? null],
    ['meta[name="leadscope-page-type"]', fixture.pageTypeMarker ?? null],
  ])
  const metadataElements = []
  if (fixture.pageDescription) {
    metadataElements.push(mockElement('meta', '', fixture.pageDescription, false, {
      name: 'description',
      content: fixture.pageDescription,
    }))
  }
  const scripts = []
  let titleReads = 0

  const page = {
    body: {},
    defaultView: {
      getComputedStyle() {
        return { display: 'block', visibility: 'visible', opacity: '1' }
      },
    },
    get title() {
      titleReads += 1
      return fixture.pageTitle
    },
    querySelector(selector) {
      const content = metadata.get(selector)
      return content ? mockElement('meta', '', content) : null
    },
    querySelectorAll(selector) {
      if (selector === 'input[type="password"]') {
        return passwordFields
      }
      if (selector === 'a[href], button, [role="button"]') {
        return controls
      }
      if (selector === 'h1, h2') {
        return headings
      }
      if (selector === 'meta[name], meta[property]') {
        return metadataElements
      }
      if (selector === 'link[rel~="canonical"][href]'
        || selector === 'script[type="application/ld+json"]'
        || selector === '[itemscope][itemtype]'
        || selector === '[typeof]') {
        return scripts
      }
      if (selector === 'a[href]') {
        return links
      }
      return []
    },
    createTreeWalker() {
      return { nextNode() { return null } }
    },
    get titleReads() {
      return titleReads
    },
  }

  return page
}

function setGlobals(fixture) {
  const page = mockDocument(fixture)
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: page,
  })
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: new URL(fixture.sourceUrl),
  })
  return page
}

function createDependencies(fixture, readers = {}) {
  let eligibilityReadCount = 0
  let informationReadCount = 0
  const page = setGlobals(fixture)

  return {
    get eligibilityReads() {
      return eligibilityReadCount
    },
    get informationReads() {
      return informationReadCount
    },
    page,
    dependencies: {
      async getActiveTab() {
        return { id: 7, url: fixture.sourceUrl }
      },
      async readPageEligibility(tabId, expectedOrigin) {
        assert.equal(tabId, 7)
        eligibilityReadCount += 1
        if (readers.readPageEligibility) {
          return readers.readPageEligibility(expectedOrigin, page)
        }
        return readPageEligibility(expectedOrigin, page)
      },
      async readPageDiscoverySnapshot(
        tabId,
        expectedOrigin,
        expectedSourceUrl,
      ) {
        assert.equal(tabId, 7)
        informationReadCount += 1
        if (readers.readPageDiscoverySnapshot) {
          return readers.readPageDiscoverySnapshot(
            expectedOrigin,
            expectedSourceUrl,
            page,
          )
        }
        return readPageDiscoverySnapshot(
          expectedOrigin,
          expectedSourceUrl,
          page,
        )
      },
      now: () => '2026-12-05T00:00:00.000Z',
    },
  }
}

try {
  const [
    controllerModule,
    policyModule,
    eligibilityModule,
    discoveryModule,
    adapterModule,
  ] = await Promise.all([
    server.ssrLoadModule('/src/scanner/manual-scan-controller.ts'),
    server.ssrLoadModule('/src/scanner/website-policy-registry.ts'),
    server.ssrLoadModule('/src/content/read-page-eligibility.ts'),
    server.ssrLoadModule('/src/content/read-page-discovery-snapshot.ts'),
    server.ssrLoadModule('/src/adapters/generic-website-adapter.ts'),
  ])
  const { runManualScan } = controllerModule
  const { evaluateWebsitePolicy, getWebsitePolicyRule } = policyModule
  readPageEligibility = eligibilityModule.readPageEligibility
  readPageDiscoverySnapshot = discoveryModule.readPageDiscoverySnapshot
  const { adapterRegistry, runAdapter } = adapterModule
  const publicFixture = await loadFixture('generic-page-public.json')
  const privateFixture = await loadFixture('generic-page-private.json')

  const checks = [
    async function unrelatedHttpsOriginsUseTheSameGenericAdapter() {
      for (const sourceUrl of [
        publicFixture.sourceUrl,
        'https://docs.example.org/guide',
        'https://v0-compute-11.vercel.app/',
      ]) {
        const fixture = { ...publicFixture, sourceUrl }
        const mock = createDependencies(fixture)
        const result = await runManualScan(mock.dependencies)

        assert.equal(result.scanStatus, 'completed', JSON.stringify(result))
        assert.equal(result.policy.status, 'limited')
        assert.equal(result.policy.category, 'general')
        assert.equal(result.pageType, 'general-page')
        assert.equal(result.provenance.adapterId, 'generic-website')
        assert.deepEqual(result.supportedCapabilities, [
          'page-metadata',
          'visible-page-information',
          'visible-listing-fields',
          'structured-data-discovery',
          'public-business-contacts',
          'social-links',
        ])
        assert.equal(
          JSON.stringify(result).includes('Hidden confidential heading'),
          false,
        )
        assert.equal(mock.eligibilityReads, 1)
        assert.equal(mock.informationReads, 1)
      }
    },
    async function unknownHttpsOriginGetsOnlyAnEligibilityProbeInitially() {
      const decision = evaluateWebsitePolicy({
        url: 'https://unlisted.example.test/page',
        stage: 'eligibility',
      })

      assert.equal(decision.status, 'limited')
      assert.equal(decision.origin, 'https://unlisted.example.test')
      assert.deepEqual(decision.capabilities, ['page-eligibility'])
      assert.deepEqual(decision.adapterIds, ['generic-website'])
      assert.match(decision.reason, /eligibility check/)
    },
    async function httpIsRejectedBeforeAnyPageReaderRuns() {
      const fixture = {
        ...publicFixture,
        sourceUrl: 'http://alpha.example.test/about',
      }
      const mock = createDependencies(fixture)
      const result = await runManualScan(mock.dependencies)

      assert.equal(result.policy.status, 'review-required')
      assert.equal(result.scanStatus, 'review-required')
      assert.equal(mock.eligibilityReads, 0)
      assert.equal(mock.informationReads, 0)
    },
    async function invalidAndUnsupportedUrlsAreRejectedBeforeReading() {
      for (const sourceUrl of [
        'not a URL',
        'chrome://extensions',
        'file:///C:/private/page.html',
        'https://user:password@example.test/',
      ]) {
        let readerCalls = 0
        const result = await runManualScan({
          async getActiveTab() {
            return { id: 7, url: sourceUrl }
          },
          async readPageEligibility() {
            readerCalls += 1
            throw new Error('Must not execute')
          },
          async readPageDiscoverySnapshot() {
            readerCalls += 1
            throw new Error('Must not execute')
          },
          now: () => '2026-12-05T00:00:00.000Z',
        })

        assert.equal(result.scanStatus, 'blocked', sourceUrl)
        assert.equal(readerCalls, 0, sourceUrl)
      }
    },
    async function marketplaceAndRestrictedHostsAreStoppedBeforeInjection() {
      for (const [sourceUrl, expectedStatus, expectedCategory] of [
        ['https://www.upwork.com/jobs/sample', 'review-required', 'marketplace'],
        ['https://fiverr.com/search', 'review-required', 'marketplace'],
        ['https://bikroy.com/en/ads', 'review-required', 'marketplace'],
        ['https://www.99designs.com/contest', 'review-required', 'marketplace'],
        ['https://peopleperhour.com/jobs', 'review-required', 'marketplace'],
        ['https://restricted.leadscope.test/page', 'blocked', 'restricted'],
      ]) {
        let readerCalls = 0
        const result = await runManualScan({
          async getActiveTab() {
            return { id: 7, url: sourceUrl }
          },
          async readPageEligibility() {
            readerCalls += 1
            throw new Error('Blocked host must not reach a reader.')
          },
          async readPageDiscoverySnapshot() {
            readerCalls += 1
            throw new Error('Blocked host must not reach a reader.')
          },
          now: () => '2026-12-05T00:00:00.000Z',
        })

        assert.equal(result.policy.status, expectedStatus)
        assert.equal(result.policy.category, expectedCategory)
        assert.equal(readerCalls, 0)
      }

      assert.equal(
        getWebsitePolicyRule('jobs.upwork.com')?.status,
        'review-required',
      )
      assert.equal(getWebsitePolicyRule('notupwork.com'), null)
    },
    async function ambiguousPrivateRoutesAreNotInjected() {
      for (const sourceUrl of [
        'https://alpha.example.test/account/profile',
        'https://alpha.example.test/#/dashboard',
        'https://alpha.example.test/members/orders',
        'https://alpha.example.test/#/my-account',
        'https://alpha.example.test/private/portal',
      ]) {
        const fixture = { ...publicFixture, sourceUrl }
        const mock = createDependencies(fixture)
        const result = await runManualScan(mock.dependencies)

        assert.equal(result.policy.status, 'review-required')
        assert.equal(mock.eligibilityReads, 0)
        assert.equal(mock.informationReads, 0)
      }
    },
    async function authenticatedAccountControlsStopBeforeDiscoveryButSignInDoesNot() {
      const authenticated = createDependencies({
        ...publicFixture,
        authenticatedControls: ['Switch account'],
      })
      const blocked = await runManualScan(authenticated.dependencies)
      assert.equal(blocked.scanStatus, 'blocked')
      assert.equal(authenticated.eligibilityReads, 1)
      assert.equal(authenticated.informationReads, 0)

      const publicBusiness = createDependencies({
        ...publicFixture,
        visibleLinks: [...publicFixture.visibleLinks, 'Sign in'],
      })
      const allowed = await runManualScan(publicBusiness.dependencies)
      assert.equal(allowed.scanStatus, 'completed')
      assert.equal(publicBusiness.informationReads, 1)
    },
    async function discoveryReaderRechecksAuthenticatedControls() {
      const fixture = {
        ...publicFixture,
        authenticatedControls: ['Member menu'],
      }
      const mock = createDependencies(fixture, {
        readPageEligibility(expectedOrigin) {
          return {
            sourceUrl: fixture.sourceUrl,
            domain: new URL(fixture.sourceUrl).hostname,
            expectedOriginMatches: expectedOrigin === new URL(fixture.sourceUrl).origin,
            pageContext: 'public-candidate',
            pageTypeMarker: null,
            reason: null,
          }
        },
      })
      const result = await runManualScan(mock.dependencies)

      assert.equal(result.scanStatus, 'blocked', JSON.stringify(result))
      assert.equal(mock.informationReads, 1)
      assert.equal(result.pageTitle, null)
      assert.deepEqual(result.extractedFields, [])
    },
    async function visibleAuthenticationControlsStopBeforePageInformationRead() {
      const fixture = {
        ...privateFixture,
        sourceUrl: 'https://alpha.example.test/about',
      }
      const mock = createDependencies(fixture)
      const result = await runManualScan(mock.dependencies)

      assert.equal(result.scanStatus, 'blocked', JSON.stringify(result))
      assert.equal(result.policy.status, 'blocked')
      assert.equal(mock.eligibilityReads, 1)
      assert.equal(mock.informationReads, 0)
      assert.equal(mock.page.titleReads, 0)
      assert.equal(result.pageTitle, null)
      assert.equal(result.extractedFields.length, 0)
      assert.equal(
        JSON.stringify(result).includes('must not be returned'),
        false,
      )
    },
    async function specializedPageTypesRequireSeparateReview() {
      const fixture = {
        ...publicFixture,
        pageTypeMarker: 'job-post',
      }
      const mock = createDependencies(fixture)
      const result = await runManualScan(mock.dependencies)

      assert.equal(result.scanStatus, 'review-required')
      assert.equal(result.pageType, 'job-post')
      assert.equal(mock.eligibilityReads, 1)
      assert.equal(mock.informationReads, 0)
      assert.equal(mock.page.titleReads, 0)
    },
    async function redirectedOriginIsBlockedBeforeVisibleInformationRead() {
      const mock = createDependencies(publicFixture, {
        readPageEligibility() {
          return {
            sourceUrl: 'https://redirect.example.org/changed',
            domain: 'redirect.example.org',
            expectedOriginMatches: false,
            pageContext: 'origin-mismatch',
            pageTypeMarker: null,
            reason: 'Origin changed',
          }
        },
      })
      const result = await runManualScan(mock.dependencies)

      assert.equal(result.scanStatus, 'blocked')
      assert.equal(result.extractedFields.length, 0)
      assert.equal(mock.informationReads, 0)
    },
    async function sameOriginNavigationDuringReadDoesNotReturnPageFields() {
      const mock = createDependencies(publicFixture, {
        readPageDiscoverySnapshot(expectedOrigin, _expectedSourceUrl, page) {
          Object.defineProperty(globalThis, 'location', {
            configurable: true,
            value: new URL('https://alpha.example.test/private'),
          })
          return readPageDiscoverySnapshot(
            expectedOrigin,
            publicFixture.sourceUrl,
            page,
          )
        },
      })
      const result = await runManualScan(mock.dependencies)

      assert.equal(result.scanStatus, 'blocked')
      assert.equal(result.extractedFields.length, 0)
      assert.equal(result.pageTitle, null)
    },
    async function oversizedListingLinkPayloadFailsClosed() {
      const mock = createDependencies(publicFixture, {
        readPageDiscoverySnapshot(expectedOrigin, expectedSourceUrl, page) {
          const snapshot = readPageDiscoverySnapshot(
            expectedOrigin,
            expectedSourceUrl,
            page,
          )
          return {
            ...snapshot,
            listingCards: [{
              title: 'A project',
              text: 'Looking for a WordPress developer for this project.',
              sourceLocation: 'article.listing-card',
              evidenceReference: 'visible-card:1',
              links: [{ href: `https://${'a'.repeat(2_050)}.example`, text: 'View project' }],
            }],
          }
        },
      })
      const result = await runManualScan(mock.dependencies)

      assert.equal(result.scanStatus, 'failed')
      assert.deepEqual(result.extractedFields, [])
      assert.equal(result.discovery, null)
      assert.match(result.message, /invalid page discovery information/)
    },
    async function pageTypeAndOriginMustMatchForAdapterSelection() {
      const policy = evaluateWebsitePolicy({
        url: 'https://docs.example.org/guide',
        stage: 'observation',
        pageContext: 'public-candidate',
        pageTypeMarker: null,
      })
      const context = {
        pageTitle: null,
        sourceUrl: 'https://docs.example.org/guide',
        domain: 'docs.example.org',
        origin: 'https://docs.example.org',
        pageType: 'general-page',
        discoveredAt: '2026-12-05T00:00:00.000Z',
        requestedCapabilities: policy.capabilities,
      }

      assert.equal(adapterRegistry.select(policy, context)?.id, 'generic-website')
      assert.equal(
        adapterRegistry.select(policy, {
          ...context,
          origin: 'https://other.example.test',
        }),
        null,
      )
      assert.equal(
        adapterRegistry.select(policy, {
          ...context,
          pageType: 'job-post',
        }),
        null,
      )
    },
    async function adapterRunnerRejectsBlockedPolicyAndMismatchedSource() {
      const policy = evaluateWebsitePolicy({
        url: 'https://docs.example.org/guide',
        stage: 'observation',
        pageContext: 'public-candidate',
        pageTypeMarker: null,
      })
      const context = {
        pageTitle: null,
        sourceUrl: 'https://docs.example.org/guide',
        domain: 'docs.example.org',
        origin: 'https://docs.example.org',
        pageType: 'general-page',
        discoveredAt: '2026-12-05T00:00:00.000Z',
        requestedCapabilities: policy.capabilities,
      }
      const adapter = adapterRegistry.select(policy, context)

      assert.ok(adapter)
      await assert.rejects(
        runAdapter(adapter, context, { ...policy, status: 'blocked' }),
        /not approved/,
      )
      await assert.rejects(
        runAdapter(
          adapter,
          { ...context, sourceUrl: 'https://other.example.test/guide' },
          policy,
        ),
        /not approved/,
      )
      await assert.rejects(
        runAdapter(
          adapter,
          {
            ...context,
            observation: {
              pageTitle: null,
              sourceUrl: context.sourceUrl,
              domain: context.domain,
              expectedOriginMatches: true,
              pageContext: 'private-or-authenticated',
              pageTypeMarker: null,
              pageType: 'general-page',
              visibleText: '',
              links: [],
              headings: [],
              metadata: [],
              structuredObservations: [],
              listingCards: [],
              structuredDataStatus: 'none',
              businessContextEvidence: null,
              reason: 'Private context',
            },
          },
          policy,
        ),
        /not approved/,
      )
    },
    async function publicMetadataAndHeadingsCarrySourceProvenance() {
      const mock = createDependencies(publicFixture)
      const result = await runManualScan(mock.dependencies)

      assert.equal(result.pageTitle, 'Northwind Studio | About')
      assert.equal(result.sourceUrl, 'https://alpha.example.test/about')
      assert.deepEqual(
        result.extractedFields.map((field) => field.name),
        ['page-title', 'meta-description'],
      )
      for (const field of result.extractedFields) {
        assert.equal(field.sourceUrl, result.sourceUrl)
        assert.equal(field.adapterId, 'generic-website')
        assert.ok(
          ['public-visible', 'public-metadata'].includes(field.visibility),
        )
        assert.ok(field.extractionMethod)
      }
      assert.equal(
        result.provenance.scannedAt,
        '2026-12-05T00:00:00.000Z',
      )
      assert.equal(result.provenance.policyStatus, 'limited')
    },
    async function injectedReaderFunctionsWorkWithoutModuleClosures() {
      const page = setGlobals(publicFixture)
      const serializedEligibilityReader = new Function(
        `return (${readPageEligibility.toString()})`,
      )()
      const serializedInformationReader = new Function(
        `return (${readPageDiscoverySnapshot.toString()})`,
      )()
      const eligibility = serializedEligibilityReader(
        'https://alpha.example.test',
        page,
      )
      const information = serializedInformationReader(
        'https://alpha.example.test',
        publicFixture.sourceUrl,
        page,
      )

      assert.equal(eligibility.pageContext, 'public-candidate')
      assert.equal(information.pageContext, 'public-candidate')
      assert.equal(information.pageTitle, publicFixture.pageTitle)
      assert.equal(information.headings.length, 2)
      assert.equal(information.metadata.some((item) => item.type === 'meta-description'), true)
    },
    async function failedInjectionHasExplicitSafeErrorState() {
      const mock = createDependencies(publicFixture, {
        readPageEligibility() {
          throw new controllerModule.ScannerAccessError('Access denied.')
        },
      })
      const result = await runManualScan(mock.dependencies)

      assert.equal(result.scanStatus, 'permission-required')
      assert.equal(result.pageTitle, null)
      assert.equal(result.extractedFields.length, 0)
      assert.equal(result.discovery, null)
      assert.match(result.message, /Access denied/)
    },
    async function failedDiscoveryInjectionReturnsNoPageData() {
      const mock = createDependencies(publicFixture, {
        readPageDiscoverySnapshot() {
          throw new controllerModule.ScannerAccessError('Discovery access denied.')
        },
      })
      const result = await runManualScan(mock.dependencies)

      assert.equal(result.scanStatus, 'permission-required')
      assert.equal(result.pageTitle, null)
      assert.equal(result.extractedFields.length, 0)
      assert.equal(result.discovery, null)
      assert.match(result.message, /Discovery access denied/)
    },
  ]

  for (const check of checks) {
    await check()
    console.log(`PASS ${check.name}`)
  }

  console.log(`\n${checks.length} universal scanner tests passed.`)
} finally {
  restoreGlobal('document', originalDocument)
  restoreGlobal('location', originalLocation)
  await server.close()
}
