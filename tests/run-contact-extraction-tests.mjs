import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'

const server = await createServer({
  appType: 'custom',
  configFile: false,
  logLevel: 'error',
  server: { middlewareMode: true },
})

const originalLocation = Object.getOwnPropertyDescriptor(globalThis, 'location')

function restoreLocation() {
  if (originalLocation) {
    Object.defineProperty(globalThis, 'location', originalLocation)
  } else {
    Reflect.deleteProperty(globalThis, 'location')
  }
}

async function loadFixture(filename) {
  return JSON.parse(await readFile(new URL(`./fixtures/${filename}`, import.meta.url), 'utf8'))
}

function snapshotFromFixture(fixture) {
  return {
    pageTitle: fixture.pageTitle,
    sourceUrl: fixture.sourceUrl,
    domain: fixture.domain,
    expectedOriginMatches: fixture.expectedOriginMatches,
    pageType: fixture.pageType,
    visibleText: fixture.visibleText,
    headings: fixture.headings,
    links: fixture.links,
  }
}

function mockElement(tagName, options = {}) {
  const attributes = new Map(Object.entries(options.attributes ?? {}))
  return {
    tagName: tagName.toUpperCase(),
    innerText: options.text ?? '',
    href: options.href ?? '',
    value: options.value ?? '',
    parentElement: options.parentElement ?? null,
    hasAttribute(name) {
      return attributes.has(name)
    },
    getAttribute(name) {
      return attributes.get(name) ?? null
    },
    getClientRects() {
      return attributes.has('hidden') ? [] : [{}]
    },
  }
}

function makeDocumentFixture(fixture) {
  const body = mockElement('body')
  const visibleParent = mockElement('p', { parentElement: body })
  const hiddenParent = mockElement('span', {
    parentElement: body,
    attributes: { hidden: '' },
  })
  const scriptParent = mockElement('script', { parentElement: body })
  const hiddenInput = mockElement('input', {
    parentElement: hiddenParent,
    value: fixture.hiddenFormValue,
  })
  const textNodes = [
    { nodeValue: fixture.visibleText, parentElement: visibleParent },
    { nodeValue: fixture.hiddenText, parentElement: hiddenParent },
    { nodeValue: fixture.scriptJson, parentElement: scriptParent },
  ]
  const anchors = fixture.links.map((link) => mockElement('a', {
    href: new URL(link.href, fixture.sourceUrl).toString(),
    text: link.text,
    parentElement: body,
  }))
  let inputQueryCount = 0
  anchors.push(mockElement('a', {
    href: 'mailto:hidden@sample.leadscope.test',
    text: 'Hidden email',
    parentElement: body,
    attributes: { hidden: '' },
  }))
  const headings = fixture.headings.map((heading) => mockElement(
    heading.level === 1 ? 'h1' : 'h2',
    { text: heading.text, parentElement: body },
  ))
  headings.push(mockElement('h2', {
    text: 'Hidden heading hidden-name@sample.leadscope.test',
    parentElement: body,
    attributes: { 'aria-hidden': 'true' },
  }))

  const page = {
    title: fixture.pageTitle,
    body,
    defaultView: {
      getComputedStyle(element) {
        return {
          display: element.hasAttribute('hidden') ? 'none' : 'block',
          visibility: element.getAttribute('aria-hidden') === 'true' ? 'hidden' : 'visible',
          opacity: '1',
        }
      },
    },
    createTreeWalker(_root, showWhatToShow) {
      assert.equal(showWhatToShow, 4)
      let index = 0
      return {
        nextNode() {
          const node = textNodes[index]
          index += 1
          return node ?? null
        },
      }
    },
    querySelectorAll(selector) {
      if (selector === 'a[href]') {
        return anchors
      }
      if (selector === 'h1, h2') {
        return headings
      }
      if (selector.includes('input')) {
        inputQueryCount += 1
        return [hiddenInput]
      }
      return []
    },
    get inputQueryCount() {
      return inputQueryCount
    },
  }
  return page
}

function setLocation(sourceUrl) {
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: new URL(sourceUrl),
  })
}

try {
  const [
    extractorModule,
    contentModule,
  ] = await Promise.all([
    server.ssrLoadModule('/src/contacts/contact-extractor.ts'),
    server.ssrLoadModule('/src/content/read-visible-contact-page.ts'),
  ])
  const {
    deduplicateEmails,
    deduplicatePhones,
    deduplicateUrls,
    extractContactsFromPage,
    identifySocialPlatform,
    normalizeContactUrl,
    normalizeEmail,
    normalizePhoneNumber,
  } = extractorModule
  const { readVisibleContactPage } = contentModule
  const fixture = await loadFixture('contact-extraction.json')
  const emptyFixture = await loadFixture('contact-empty-page.json')
  const snapshot = snapshotFromFixture(fixture)
  const emptySnapshot = snapshotFromFixture(emptyFixture)
  const scannedAt = '2026-12-05T00:00:00.000Z'

  const checks = [
    async function validVisibleEmailExtraction() {
      const result = extractContactsFromPage(snapshot, 'contact-page', scannedAt)
      assert.equal(result.emails.status, 'available')
      assert.equal(result.emails.fields[0]?.value, 'hello@sample.leadscope.test')
      assert.equal(result.emails.fields[0]?.normalizedValue, 'hello@sample.leadscope.test')
      assert.equal(result.emails.fields[0]?.extractionMethod, 'visible-page-text')
    },
    async function invalidEmailsAreRejected() {
      const result = extractContactsFromPage({
        ...snapshot,
        visibleText: 'Bad addresses: user@@sample.test, missing-domain@, and first..last@sample.test.',
        links: [{ href: 'mailto:invalid@@sample.test', text: 'Email' }],
        headings: [],
        pageTitle: 'Contact',
      }, 'contact-page', scannedAt)
      assert.equal(result.emails.status, 'not-available')
      assert.deepEqual(result.emails.fields, [])
    },
    async function visibleMailtoLinkIsExtracted() {
      const result = extractContactsFromPage({
        ...snapshot,
        visibleText: 'Contact the studio for more information.',
        links: [{ href: 'mailto:hello@sample.leadscope.test?subject=Hello', text: 'Email us' }],
      }, 'contact-page', scannedAt)
      assert.equal(result.emails.fields[0]?.extractionMethod, 'visible-mailto-anchor')
    },
    async function visiblePhoneRequiresPhoneEvidence() {
      const result = extractContactsFromPage(snapshot, 'contact-page', scannedAt)
      assert.equal(result.phones.fields[0]?.value, '+1 (555) 010-0100')
      assert.equal(result.phones.fields[0]?.normalizedValue, '+15550100100')
      assert.equal(result.phones.fields[0]?.extractionMethod, 'visible-page-text')
    },
    async function visibleTelLinkIsExtracted() {
      const result = extractContactsFromPage({
        ...snapshot,
        visibleText: 'Call our office for business inquiries.',
        links: [{ href: 'tel:+15550100100', text: '+1 (555) 010-0100' }],
      }, 'contact-page', scannedAt)
      assert.equal(result.phones.fields[0]?.extractionMethod, 'visible-tel-anchor')
      assert.equal(result.phones.fields[0]?.value, '+15550100100')
    },
    async function invalidPhoneLikeNumbersAreRejected() {
      const result = extractContactsFromPage({
        ...snapshot,
        visibleText: 'Order reference 123-456-7890 and release date 2026-12-05. Phone: 12345.',
        links: [],
        headings: [],
        pageTitle: 'Contact',
      }, 'contact-page', scannedAt)
      assert.deepEqual(result.phones.fields, [])
    },
    async function supportedSocialLinksAreDetected() {
      const result = extractContactsFromPage(snapshot, 'contact-page', scannedAt)
      assert.deepEqual(
        result.socialLinks.fields.map((field) => field.socialPlatform),
        ['linkedin', 'facebook', 'instagram', 'x', 'youtube'],
      )
    },
    async function unrelatedUrlsAreNotSocialLinks() {
      const result = extractContactsFromPage({
        ...snapshot,
        visibleText: 'Unrelated web links.',
        links: [
          { href: 'https://notlinkedin.com/sample', text: 'Directory profile' },
          { href: 'https://partner.example/sample', text: 'Partner' },
        ],
        headings: [],
        pageTitle: 'Contact',
      }, 'contact-page', scannedAt)
      assert.deepEqual(result.socialLinks.fields, [])
    },
    async function labeledBusinessWebsiteIsDetected() {
      const result = extractContactsFromPage(snapshot, 'contact-page', scannedAt)
      assert.equal(result.websites.fields.length, 1)
      assert.equal(
        result.websites.fields[0]?.normalizedValue,
        'https://sample-studio.example/',
      )
    },
    async function duplicatesAreRemovedWithoutMergingDistinctValues() {
      const result = extractContactsFromPage({
        ...snapshot,
        links: [
          ...snapshot.links,
          { href: 'https://linkedin.com/company/sample-studio?duplicate=true', text: 'LinkedIn duplicate' },
          { href: 'tel:+15550100100', text: 'Same phone' },
          { href: 'mailto:HELLO@sample.leadscope.test', text: 'Same email' },
        ],
      }, 'contact-page', scannedAt)
      assert.equal(result.emails.fields.length, 1)
      assert.equal(result.phones.fields.length, 1)
      assert.equal(result.socialLinks.fields.filter((field) =>
        field.socialPlatform === 'linkedin').length, 1)
      assert.equal(result.emails.fields[0]?.normalizedValue, 'hello@sample.leadscope.test')
      assert.equal(result.phones.fields[0]?.normalizedValue, '+15550100100')
    },
    async function missingContactsRemainUnavailable() {
      const result = extractContactsFromPage(emptySnapshot, 'contact-page', scannedAt)
      assert.equal(result.status, 'no-contact-data')
      assert.equal(result.classification, 'unknown')
      for (const contactGroup of [
        result.businessName,
        result.emails,
        result.phones,
        result.websites,
        result.socialLinks,
      ]) {
        assert.equal(contactGroup.status, 'not-available')
        assert.deepEqual(contactGroup.fields, [])
      }
    },
    async function hiddenContentIsExcluded() {
      setLocation(fixture.sourceUrl)
      const page = makeDocumentFixture(fixture)
      const pageSnapshot = readVisibleContactPage('https://demo.leadscope.test', 'contact-page', page)
      const result = extractContactsFromPage(pageSnapshot, 'contact-page', scannedAt)

      assert.equal(pageSnapshot.visibleText.includes(fixture.hiddenText), false)
      assert.equal(page.inputQueryCount, 0)
      assert.equal(pageSnapshot.links.some((link) => link.href.includes('hidden@')), false)
      assert.equal(JSON.stringify(result).includes('private@sample.leadscope.test'), false)
      assert.equal(JSON.stringify(result).includes(fixture.hiddenFormValue), false)
      assert.equal(JSON.stringify(result).includes('010-0199'), false)
    },
    async function scriptsAndEmbeddedJsonAreExcluded() {
      setLocation(fixture.sourceUrl)
      const pageSnapshot = readVisibleContactPage(
        'https://demo.leadscope.test',
        'contact-page',
        makeDocumentFixture(fixture),
      )
      const result = extractContactsFromPage(pageSnapshot, 'contact-page', scannedAt)

      assert.equal(pageSnapshot.visibleText.includes(fixture.scriptJson), false)
      assert.equal(JSON.stringify(result).includes('embedded@sample.leadscope.test'), false)
      assert.equal(JSON.stringify(result).includes('010-0188'), false)
    },
    async function visibleContactReaderBlocksUnexpectedHostBeforeDomRead() {
      setLocation(fixture.sourceUrl)
      const page = makeDocumentFixture(fixture)
      let bodyReads = 0
      Object.defineProperty(page, 'body', {
        configurable: true,
        get() {
          bodyReads += 1
          throw new Error('Unapproved page DOM must not be accessed.')
        },
      })

      const result = readVisibleContactPage('http://demo.leadscope.test', 'contact-page', page)
      assert.equal(result.expectedOriginMatches, false)
      assert.equal(result.visibleText, '')
      assert.equal(bodyReads, 0)
    },
    async function malformedSourceUrlsAreRejected() {
      const result = extractContactsFromPage({
        ...snapshot,
        sourceUrl: 'http://[',
      }, 'contact-page', scannedAt)
      assert.equal(result.status, 'invalid-source')
      assert.deepEqual(result.emails.fields, [])
    },
    async function credentialedHttpAndMismatchedSourceUrlsAreRejected() {
      for (const sourceUrl of [
        'https://user:password@demo.leadscope.test/contact',
        'https://user@demo.leadscope.test/contact',
        'http://demo.leadscope.test/contact',
        'https://other.example.test/contact',
      ]) {
        const result = extractContactsFromPage({
          ...snapshot,
          sourceUrl,
        }, 'contact-page', scannedAt)
        assert.equal(result.status, 'invalid-source', sourceUrl)
        assert.deepEqual(result.emails.fields, [], sourceUrl)
      }
    },
    async function pageTypeMismatchIsRejected() {
      const result = extractContactsFromPage({
        ...snapshot,
        pageType: 'business-page',
      }, 'contact-page', scannedAt)
      assert.equal(result.status, 'invalid-source')
      assert.deepEqual(result.emails.fields, [])
    },
    async function contactClassificationDoesNotGuess() {
      const business = extractContactsFromPage(snapshot, 'contact-page', scannedAt)
      const individual = extractContactsFromPage({
        ...emptySnapshot,
        visibleText: 'Personal profile. Individual contact information.',
      }, 'contact-page', scannedAt)
      const unknown = extractContactsFromPage(emptySnapshot, 'contact-page', scannedAt)

      assert.equal(business.classification, 'business')
      assert.equal(individual.classification, 'individual')
      assert.equal(unknown.classification, 'unknown')
      assert.equal(unknown.classificationConfidence, 0)
      assert.equal(unknown.businessName.status, 'not-available')
    },
    async function bodyOnlyBusinessMentionDoesNotEstablishBusinessContactContext() {
      const result = extractContactsFromPage({
        ...emptySnapshot,
        pageTitle: 'Contact',
        headings: [{ level: 1, text: 'Personal portfolio' }],
        visibleText: 'I support business projects. Personal profile email me at me@example.test.',
      }, 'contact-page', scannedAt)

      assert.equal(result.classification, 'individual')
      assert.equal(result.businessName.status, 'not-available')
    },
    async function marketingHeadingDoesNotOverrideClearBrandInPageTitle() {
      const result = extractContactsFromPage({
        ...emptySnapshot,
        pageType: 'business-page',
        pageTitle: 'COMPUTE - AI Agents for Distributed Computing',
        headings: [
          { level: 1, text: 'Distributed compute, agents that automate' },
        ],
      }, 'business-page', scannedAt)

      assert.equal(result.businessName.fields[0]?.value, 'COMPUTE')
      assert.equal(result.businessName.fields[0]?.extractionMethod, 'page-title')
    },
    async function extractedFieldsCarryProvenanceAndConfidence() {
      const result = extractContactsFromPage(snapshot, 'contact-page', scannedAt)
      const allFields = [
        ...result.businessName.fields,
        ...result.emails.fields,
        ...result.phones.fields,
        ...result.websites.fields,
        ...result.socialLinks.fields,
      ]

      assert.ok(allFields.length > 0)
      for (const field of allFields) {
        assert.ok(field.type)
        assert.ok(field.value)
        assert.ok(field.sourceUrl)
        assert.ok(field.extractionMethod)
        assert.equal(field.visibility, 'public-visible')
        assert.ok(field.confidence > 0 && field.confidence <= 1)
        assert.equal(field.extractedAt, scannedAt)
        assert.ok(['business', 'individual', 'unknown'].includes(field.classification))
      }
    },
    async function normalizationHelpersAreReusable() {
      assert.equal(normalizeEmail('  Hello@Example.test '), 'hello@example.test')
      assert.equal(normalizeEmail('invalid@'), null)
      assert.equal(normalizePhoneNumber('+1 (555) 010-0100'), '+15550100100')
      assert.equal(normalizeContactUrl('https://www.linkedin.com/company/acme?ref=x'), 'https://linkedin.com/company/acme')
      assert.equal(identifySocialPlatform('www.twitter.com'), 'x')
      assert.equal(identifySocialPlatform('notlinkedin.com'), null)
      assert.equal(deduplicateEmails([
        { value: 'A@Example.test' },
        { value: 'a@example.test' },
      ]).length, 1)
      assert.equal(deduplicatePhones([
        { normalizedValue: '+15550100100' },
        { normalizedValue: '+15550100100' },
      ]).length, 1)
      assert.equal(deduplicateUrls([
        { normalizedValue: 'https://example.test/' },
        { normalizedValue: 'https://example.test/' },
      ]).length, 1)
    },
  ]

  for (const check of checks) {
    await check()
    console.log(`PASS ${check.name}`)
  }

  console.log(`\n${checks.length} contact extraction tests passed.`)
} finally {
  restoreLocation()
  await server.close()
}
