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
let readPageMetadata

function restoreGlobal(name, descriptor) {
  if (descriptor) {
    Object.defineProperty(globalThis, name, descriptor)
  } else {
    Reflect.deleteProperty(globalThis, name)
  }
}

function fixtureMetadata(html) {
  const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim()
  const sourceUrl = html.match(/data-test-url="([^"]+)"/i)?.[1]
  const pageTypeMarker = html.match(
    /<meta\s+name="leadscope-page-type"\s+content="([^"]+)"/i,
  )?.[1]

  if (!title || !sourceUrl || !pageTypeMarker) {
    throw new Error('Scanner fixture is missing title, source URL, or page-type marker.')
  }

  return { title, sourceUrl, pageTypeMarker }
}

async function loadFixture(filename) {
  const html = await readFile(new URL(`./fixtures/${filename}`, import.meta.url), 'utf8')
  return { html, ...fixtureMetadata(html) }
}

function withFixtureDocument(fixture, callback) {
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      title: fixture.title,
      querySelector(selector) {
        return selector === 'meta[name="leadscope-page-type"]'
          ? { content: fixture.pageTypeMarker }
          : null
      },
    },
  })
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: new URL(fixture.sourceUrl),
  })

  try {
    return callback()
  } finally {
    restoreGlobal('document', originalDocument)
    restoreGlobal('location', originalLocation)
  }
}

function createDependencies(fixture) {
  let metadataReadCount = 0
  let contactReadCount = 0
  return {
    get metadataReads() {
      return metadataReadCount
    },
    get contactReads() {
      return contactReadCount
    },
    dependencies: {
      async getActiveTab() {
        return { id: 7, url: fixture.sourceUrl, title: fixture.title }
      },
      async readPageMetadata(_tabId, expectedHostname) {
        metadataReadCount += 1
        return withFixtureDocument(
          fixture,
          () => readPageMetadata(expectedHostname),
        )
      },
      async readVisibleContactPage() {
        contactReadCount += 1
        throw new Error('Contact reading is not approved by the Phase 2A test policy.')
      },
      now: () => '2026-12-05T00:00:00.000Z',
    },
  }
}

try {
  const [controllerModule, policyModule, contentModule] = await Promise.all([
    server.ssrLoadModule('/src/scanner/manual-scan-controller.ts'),
    server.ssrLoadModule('/src/scanner/website-policy-registry.ts'),
    server.ssrLoadModule('/src/content/read-page-metadata.ts'),
  ])
  const { runManualScan } = controllerModule
  const { getWebsitePolicy } = policyModule
  readPageMetadata = contentModule.readPageMetadata

  const checks = [
    async function approvedBusinessFixture() {
      const fixture = await loadFixture('approved-business.html')
      const mock = createDependencies(fixture)
      const result = await runManualScan(mock.dependencies)

      assert.equal(result.scanStatus, 'completed', JSON.stringify(result))
      assert.equal(result.pageTitle, fixture.title)
      assert.equal(result.sourceUrl, 'https://demo.leadscope.test/business')
      assert.equal(result.domain, 'demo.leadscope.test')
      assert.equal(result.pageType, 'business-page')
      assert.deepEqual(result.extractedFields, [])
      assert.equal(result.provenance.adapterId, 'approved-test-generic')
      assert.equal(result.provenance.pageTypeSource, 'approved-test-meta')
      assert.equal(result.contacts.status, 'not-authorized')
      assert.equal(mock.metadataReads, 1)
      assert.equal(mock.contactReads, 0)
    },
    async function publicContactFixtureIsNotExtracted() {
      const fixture = await loadFixture('public-contact-page.html')
      assert.match(fixture.html, /hello@sample\.leadscope\.test/)
      assert.match(fixture.html, /\+1 \(555\) 010-0100/)
      assert.match(fixture.html, /private@sample\.leadscope\.test/)

      const mock = createDependencies(fixture)
      const result = await runManualScan(mock.dependencies)
      const serializedResult = JSON.stringify(result)

      assert.equal(result.scanStatus, 'completed')
      assert.equal(result.pageType, 'contact-page')
      assert.deepEqual(result.extractedFields, [])
      assert.equal(serializedResult.includes('hello@sample.leadscope.test'), false)
      assert.equal(serializedResult.includes('555) 010-0100'), false)
      assert.equal(serializedResult.includes('private@sample.leadscope.test'), false)
      assert.equal(result.contacts.status, 'not-authorized')
      assert.equal(mock.contactReads, 0)
    },
    async function unsupportedDomainIsBlockedBeforePageRead() {
      const fixture = await loadFixture('unsupported-domain.html')
      const mock = createDependencies(fixture)
      const result = await runManualScan(mock.dependencies)

      assert.equal(getWebsitePolicy('unlisted.example.test').supportStatus, 'Unsupported')
      assert.equal(result.scanStatus, 'unsupported')
      assert.equal(result.provenance.adapterId, null)
      assert.deepEqual(result.extractedFields, [])
      assert.equal(mock.metadataReads, 0)
      assert.equal(mock.contactReads, 0)
    },
    async function restrictedPlatformIsBlockedBeforePageRead() {
      const fixture = await loadFixture('restricted-platform.html')
      const mock = createDependencies(fixture)
      const result = await runManualScan(mock.dependencies)

      assert.equal(getWebsitePolicy('restricted.leadscope.test').supportStatus, 'Restricted')
      assert.equal(result.scanStatus, 'restricted')
      assert.equal(result.provenance.adapterId, null)
      assert.deepEqual(result.extractedFields, [])
      assert.equal(mock.metadataReads, 0)
      assert.equal(mock.contactReads, 0)
    },
    async function marketplaceAuthorizationBlocksPageRead() {
      const fixture = await loadFixture('approved-business.html')
      fixture.sourceUrl = 'https://www.upwork.com/jobs/sample'
      const mock = createDependencies(fixture)
      const result = await runManualScan(mock.dependencies)

      assert.equal(result.scanStatus, 'requires-authorization')
      assert.equal(result.provenance.supportStatus, 'Requires Authorization')
      assert.equal(mock.metadataReads, 0)
      assert.equal(mock.contactReads, 0)
    },
    async function unsupportedPageTypeDoesNotSelectAdapter() {
      const fixture = await loadFixture('approved-business.html')
      fixture.pageTypeMarker = 'job-post'
      const mock = createDependencies(fixture)
      const result = await runManualScan(mock.dependencies)

      assert.equal(result.scanStatus, 'unsupported')
      assert.equal(result.pageType, 'job-post')
      assert.equal(result.provenance.adapterId, null)
      assert.equal(mock.metadataReads, 1)
      assert.equal(mock.contactReads, 0)
    },
    async function nonHttpTabsAreNeverInjected() {
      const fixture = await loadFixture('approved-business.html')
      let metadataReadCount = 0
      const result = await runManualScan({
        async getActiveTab() {
          return { id: 8, url: 'chrome://extensions', title: 'Extensions' }
        },
        async readPageMetadata() {
          metadataReadCount += 1
          return {
            pageTitle: 'Should not be read',
            sourceUrl: fixture.sourceUrl,
            domain: 'demo.leadscope.test',
            pageTypeMarker: 'business-page',
            expectedHostMatches: true,
          }
        },
        now: () => '2026-12-05T00:00:00.000Z',
      })

      assert.equal(result.scanStatus, 'unsupported')
      assert.equal(metadataReadCount, 0)
    },
    async function malformedTabUrlsAreNeverInjected() {
      let metadataReadCount = 0
      const result = await runManualScan({
        async getActiveTab() {
          return { id: 8, url: 'not a valid URL', title: 'Invalid URL' }
        },
        async readPageMetadata() {
          metadataReadCount += 1
          throw new Error('Must not execute')
        },
        now: () => '2026-12-05T00:00:00.000Z',
      })

      assert.equal(result.scanStatus, 'unsupported')
      assert.equal(metadataReadCount, 0)
    },
    async function injectedMetadataMustMatchItsSourceDomain() {
      const fixture = await loadFixture('approved-business.html')
      const result = await runManualScan({
        async getActiveTab() {
          return { id: 7, url: fixture.sourceUrl, title: fixture.title }
        },
        async readPageMetadata() {
          return {
            pageTitle: fixture.title,
            sourceUrl: 'https://unlisted.example.test/business',
            domain: 'demo.leadscope.test',
            pageTypeMarker: 'business-page',
            expectedHostMatches: true,
          }
        },
        now: () => '2026-12-05T00:00:00.000Z',
      })

      assert.equal(result.scanStatus, 'failed')
      assert.equal(result.provenance.adapterId, null)
      assert.deepEqual(result.extractedFields, [])
    },
    async function priorityMarketplacesRequireAuthorization() {
      for (const hostname of [
        'fiverr.com',
        'www.upwork.com',
        'freelancer.com',
        '99designs.com',
      ]) {
        assert.equal(
          getWebsitePolicy(hostname).supportStatus,
          'Requires Authorization',
          `${hostname} must remain blocked pending review.`,
        )
      }

      assert.equal(getWebsitePolicy('notupwork.com').supportStatus, 'Unsupported')
      assert.equal(
        getWebsitePolicy('sub.demo.leadscope.test').supportStatus,
        'Unsupported',
        'The approved test host must match exactly.',
      )
    },
  ]

  for (const check of checks) {
    await check()
    console.log(`PASS ${check.name}`)
  }

  console.log(`\n${checks.length} scanner foundation tests passed.`)
} finally {
  restoreGlobal('document', originalDocument)
  restoreGlobal('location', originalLocation)
  await server.close()
}
