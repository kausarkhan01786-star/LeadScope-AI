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

async function loadFixture(name) {
  return JSON.parse(
    await readFile(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'),
  )
}

function element(tagName, text = '', attributes = {}, parentElement = null) {
  const values = new Map(Object.entries(attributes))
  return {
    tagName: tagName.toUpperCase(),
    className: values.get('class') ?? '',
    innerText: text,
    textContent: text,
    href: values.get('href') ?? '',
    content: values.get('content') ?? '',
    parentElement,
    hasAttribute(name) {
      return values.has(name)
    },
    getAttribute(name) {
      return values.get(name) ?? null
    },
    getClientRects() {
      return values.has('hidden') ? [] : [{}]
    },
    querySelectorAll(selector) {
      if (selector === 'a[href]') {
        return this.anchors ?? []
      }
      if (selector === 'h1, h2, h3, h4') {
        return this.cardHeadings ?? []
      }
      return this.properties?.filter((item) =>
        selector === '[itemprop]'
          ? item.hasAttribute('itemprop')
          : item.hasAttribute('property')) ?? []
    },
  }
}

function createPage(fixture) {
  const body = element('body')
  const visibleText = element('p', fixture.visibleText, {}, body)
  const hiddenText = element('span', 'private-hidden@invalid.example 555-010-0199', {
    hidden: '',
  }, body)
  const headings = fixture.headings.map((heading) =>
    element(heading.level === 1 ? 'h1' : 'h2', heading.text, {}, body))
  const listingContainer = element('div', '', { class: 'listing-grid' }, body)
  const listingCards = (fixture.listingCards ?? []).map((card) => {
    const root = element('article', card.text, {
      class: 'listing-card',
      ...(card.hidden ? { hidden: '' } : {}),
    }, listingContainer)
    root.anchors = card.links.map((link) =>
      element('a', link.text, { href: link.href }, root))
    root.cardHeadings = [element('h2', card.title, {}, root)]
    return root
  })
  const links = fixture.visibleLinks.map((link) =>
    element('a', link.text, { href: link.href }, body))
  links.push(...listingCards.flatMap((card) => card.anchors))
  const controls = [
    ...links,
    ...(fixture.authenticatedControls ?? []).map((label) =>
      element('button', label, {}, body)),
  ]
  links.push(element('a', 'Hidden email', {
    href: 'mailto:private-hidden@invalid.example',
    hidden: '',
  }, body))
  const meta = fixture.metadata.map((item) =>
    element('meta', '', {
      [item.attribute]: item.key,
      content: item.content,
    }, body))
  const canonicalLinks = fixture.canonicalUrl
    ? [element('link', '', {
      rel: 'canonical',
      href: fixture.canonicalUrl,
    }, body)]
    : []
  const scripts = fixture.jsonLd.map((value) =>
    element(
      'script',
      typeof value === 'string' ? value : JSON.stringify(value),
      { type: 'application/ld+json' },
      body,
    ))
  const makeStructuredRoots = (records, sourceType) => records.map((record) => {
    const root = element('div', '', {
      [sourceType === 'microdata' ? 'itemscope' : 'typeof']: '',
      [sourceType === 'microdata' ? 'itemtype' : 'typeof']: record.type,
    }, body)
    root.properties = record.properties.map((property) =>
      element('span', property.value, {
        [sourceType === 'microdata' ? 'itemprop' : 'property']: property.name,
      }, root))
    return root
  })
  const microdataRoots = makeStructuredRoots(fixture.microdata, 'microdata')
  const rdfaRoots = makeStructuredRoots(fixture.rdfa, 'rdfa')
  const nodes = [
    { nodeValue: fixture.visibleText, parentElement: visibleText },
    {
      nodeValue: 'private-hidden@invalid.example 555-010-0199',
      parentElement: hiddenText,
    },
  ]
  const page = {
    body,
    title: fixture.pageTitle,
    defaultView: {
      getComputedStyle(item) {
        return {
          display: item.hasAttribute('hidden') ? 'none' : 'block',
          visibility: 'visible',
          opacity: '1',
        }
      },
    },
    querySelector(selector) {
      return selector === 'meta[name="leadscope-page-type"]' ? null : null
    },
    querySelectorAll(selector) {
      if (selector === 'input[type="password"]') {
        return []
      }
      if (selector === 'a[href], button, [role="button"]') {
        return controls
      }
      if (selector === 'a[href]') {
        return links
      }
      if (selector === 'meta[name], meta[property]') {
        return meta
      }
      if (selector === 'link[rel~="canonical"][href]') {
        return canonicalLinks
      }
      if (selector === 'script[type="application/ld+json"]') {
        return scripts
      }
      if (selector === '[itemscope][itemtype]') {
        return microdataRoots
      }
      if (selector === '[typeof]') {
        return rdfaRoots
      }
      if (selector === 'h1, h2') {
        return headings
      }
      if (selector === 'article, li, [role="listitem"], div[class]') {
        return listingCards
      }
      return []
    },
    createTreeWalker() {
      let index = 0
      return {
        nextNode() {
          const current = nodes[index]
          index += 1
          return current ?? null
        },
      }
    },
  }
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: new URL(fixture.sourceUrl),
  })
  return page
}

try {
  const [readerModule, discoveryModule, leadTypesModule] = await Promise.all([
    server.ssrLoadModule('/src/content/read-page-discovery-snapshot.ts'),
    server.ssrLoadModule('/src/discovery/page-discovery.ts'),
    server.ssrLoadModule('/src/leads/types.ts'),
  ])
  const { readPageDiscoverySnapshot } = readerModule
  const { discoverPage } = discoveryModule
  const { leadRecordSchema } = leadTypesModule
  const fixtures = {
    organization: await loadFixture('discovery-organization.json'),
    localBusiness: await loadFixture('discovery-local-business.json'),
    hiddenPerson: await loadFixture('discovery-person-hidden.json'),
    visiblePerson: await loadFixture('discovery-person-visible.json'),
    invalidContactPoint: await loadFixture('discovery-invalid-contact-point.json'),
    businessSubtypes: await loadFixture('discovery-business-subtypes.json'),
    microdata: await loadFixture('discovery-microdata.json'),
    rdfa: await loadFixture('discovery-rdfa.json'),
    malformed: await loadFixture('discovery-malformed.json'),
    empty: await loadFixture('discovery-empty.json'),
    multiLeadCards: await loadFixture('generic-multi-lead-cards.json'),
  }
  const discoveredAt = '2026-12-05T00:00:00.000Z'
  const readFixture = (fixture) => {
    const page = createPage(fixture)
    return readPageDiscoverySnapshot(
      new URL(fixture.sourceUrl).origin,
      fixture.sourceUrl,
      page,
    )
  }
  const discoverFixture = (fixture) =>
    discoverPage(readFixture(fixture), discoveredAt)

  const checks = [
    async function metadataSourcesAndConflictsArePreserved() {
      const snapshot = readFixture(fixtures.organization)
      const result = discoverPage(snapshot, discoveredAt)
      const titleValues = result.metadata
        .filter((field) => ['page-title', 'og-title', 'twitter-title'].includes(field.type))
        .map((field) => field.value)

      assert.deepEqual(titleValues, [
        'Northwind Studio | About',
        'Northwind Studio — Design',
        'Northwind Studio official',
      ])
      assert.equal(result.metadata.some((field) => field.type === 'meta-description'), true)
      assert.equal(result.metadata.some((field) => field.type === 'canonical-url'), true)
      assert.equal(result.metadata.some((field) => field.type === 'og-site-name'), true)
      assert.equal(result.metadata.some((field) => field.type === 'twitter-site'), true)
      assert.equal(result.metadata.some((field) => field.type === 'application-name'), true)
      assert.ok(result.metadata.every((field) => field.sourceUrl === 'https://northwind.example/about'))
    },
    async function organizationJsonLdYieldsBusinessContactEvidence() {
      const result = discoverFixture(fixtures.organization)
      assert.equal(result.status, 'discovered')
      assert.equal(result.contacts.classification, 'business')
      assert.equal(result.contacts.businessName.fields[0]?.value, 'Northwind Studio')
      assert.equal(result.contacts.emails.fields.length, 1)
      assert.equal(result.contacts.emails.fields[0]?.normalizedValue, 'hello@northwind.example')
      assert.ok(result.contacts.emails.fields[0]?.evidence.length >= 2)
      assert.equal(result.contacts.phones.fields[0]?.normalizedValue, '+15550100123')
      assert.equal(result.contacts.socialLinks.fields.length, 1)
      assert.equal(result.contacts.socialLinks.fields[0]?.socialPlatform, 'linkedin')
      assert.equal(result.structuredBusinessFields.some((field) => field.type === 'address'), true)
    },
    async function localBusinessJsonLdAndContactPointAreSupported() {
      const result = discoverFixture(fixtures.localBusiness)
      assert.equal(result.contacts.businessName.fields[0]?.value, 'Harbor Cafe')
      assert.equal(result.contacts.emails.fields.length, 2)
      assert.equal(result.contacts.emails.fields.some((field) => field.value === 'sales@harbor-cafe.example'), true)
      assert.equal(result.contacts.emails.fields.some((field) => field.value === 'team@harbor-cafe.example'), true)
      assert.equal(result.contacts.phones.fields[0]?.normalizedValue, '+15550100456')
      assert.equal(result.contacts.phones.fields.some((field) => field.normalizedValue === '+15550100999'), false)
      assert.equal(result.contacts.websites.status, 'not-available')
      assert.equal(result.structuredBusinessFields.some((field) => field.type === 'address'), true)
    },
    async function hiddenPersonContactPointValuesAreExcludedButBusinessContactsRemain() {
      const snapshot = readFixture(fixtures.hiddenPerson)
      const result = discoverPage(snapshot, discoveredAt)

      assert.equal(snapshot.structuredObservations.some((observation) =>
        observation.value === 'private-person@northwind.example'), false)
      assert.equal(snapshot.structuredObservations.some((observation) =>
        observation.value === '+1-555-010-0991'), false)
      assert.equal(result.contacts.emails.fields.some((field) =>
        field.value === 'private-person@northwind.example'), false)
      assert.equal(result.contacts.phones.fields.some((field) =>
        field.normalizedValue === '+15550100991'), false)
      assert.equal(result.contacts.emails.fields.some((field) =>
        field.value === 'sales@northwind.example'), true)
      assert.equal(result.contacts.phones.fields.some((field) =>
        field.normalizedValue === '+15550100992'), true)
    },
    async function visiblyPresentedPersonBusinessContactsRetainStructuredEvidence() {
      const result = discoverFixture(fixtures.visiblePerson)
      const email = result.contacts.emails.fields.find((field) =>
        field.value === 'public-person@northwind.example')
      const phone = result.contacts.phones.fields.find((field) =>
        field.normalizedValue === '+15550100993')

      assert.ok(email?.evidence.some((item) =>
        item.sourceType === 'json-ld' && item.reference.includes('.person.email')))
      assert.ok(phone?.evidence.some((item) =>
        item.sourceType === 'json-ld' && item.reference.includes('.person.telephone')))
    },
    async function invalidContactPointTypesAndMalformedValuesAreIgnored() {
      const snapshot = readFixture(fixtures.invalidContactPoint)
      const result = discoverPage(snapshot, discoveredAt)

      assert.equal(snapshot.structuredObservations.some((observation) =>
        observation.value.includes('invalid-contact-point')), false)
      assert.equal(result.contacts.emails.fields.some((field) =>
        field.value.includes('invalid-contact-point')), false)
      assert.equal(result.contacts.phones.fields.some((field) =>
        field.value.includes('invalid-contact-point')), false)
    },
    async function selectedBusinessSubtypesAreRecognizedWithoutAcceptingUnknownTypes() {
      const result = discoverFixture(fixtures.businessSubtypes)
      const businessTypes = result.structuredBusinessFields
        .filter((field) => field.type === 'business-type')
        .map((field) => field.value)

      assert.deepEqual(businessTypes, ['Dentist', 'Hotel', 'LegalService', 'AutoDealer'])
      assert.equal(result.contacts.emails.fields.some((field) =>
        field.value === 'not-a-business@northwind.example'), false)
    },
    async function newPrivateRouteAndControlSignalsFailClosed() {
      const routeFixture = {
        ...fixtures.organization,
        sourceUrl: 'https://northwind.example/members/orders',
      }
      const routeSnapshot = readFixture(routeFixture)
      assert.equal(routeSnapshot.pageContext, 'private-or-authenticated')
      assert.deepEqual(routeSnapshot.metadata, [])
      assert.deepEqual(routeSnapshot.structuredObservations, [])

      const controlFixture = {
        ...fixtures.organization,
        authenticatedControls: ['Switch account'],
      }
      const controlSnapshot = readFixture(controlFixture)
      assert.equal(controlSnapshot.pageContext, 'private-or-authenticated')
      assert.deepEqual(controlSnapshot.metadata, [])
      assert.deepEqual(controlSnapshot.structuredObservations, [])
    },
    async function microdataBusinessPropertiesAreReadOnlyAndAttributed() {
      const result = discoverFixture(fixtures.microdata)
      assert.equal(result.contacts.businessName.fields[0]?.value, 'Brightline Services')
      assert.equal(result.contacts.emails.fields[0]?.value, 'hello@brightline.example')
      assert.equal(result.contacts.phones.fields[0]?.normalizedValue, '+15550100789')
      assert.equal(result.contacts.socialLinks.fields[0]?.socialPlatform, 'facebook')
      assert.equal(result.contacts.emails.fields[0]?.sourceType, 'microdata')
      assert.equal(result.structuredBusinessFields.some((field) => field.type === 'address'), true)
    },
    async function rdfaBusinessPropertiesAreSupported() {
      const result = discoverFixture(fixtures.rdfa)
      assert.equal(result.contacts.businessName.fields[0]?.value, 'Cedar Consulting')
      assert.equal(result.contacts.emails.fields[0]?.value, 'contact@cedar-consulting.example')
      assert.equal(result.contacts.phones.fields[0]?.normalizedValue, '+15550100888')
      assert.equal(result.contacts.socialLinks.fields[0]?.socialPlatform, 'x')
      assert.equal(result.contacts.emails.fields[0]?.sourceType, 'rdfa')
    },
    async function hiddenContentAndInvalidStructuredContactsAreExcluded() {
      const snapshot = readFixture(fixtures.organization)
      assert.equal(snapshot.visibleText.includes('private-hidden@invalid.example'), false)
      assert.equal(snapshot.links.some((link) => link.href.includes('private-hidden')), false)
      assert.equal(JSON.stringify(snapshot).includes('555-010-0199'), false)
      assert.equal(JSON.stringify(snapshot).includes('private-person@northwind.example'), false)
      assert.equal(JSON.stringify(snapshot).includes('private-script@northwind.example'), false)
      const result = discoverFixture(fixtures.localBusiness)
      assert.equal(result.contacts.emails.fields.some((field) => field.value.includes('invalid')), false)
      assert.equal(result.contacts.phones.fields.some((field) => field.value === '12345'), false)
    },
    async function malformedStructuredDataAndEmptyPagesHaveExplicitStates() {
      const malformed = discoverFixture(fixtures.malformed)
      const empty = discoverFixture(fixtures.empty)
      assert.equal(malformed.structuredDataStatus, 'malformed')
      assert.equal(malformed.status, 'partial')
      assert.match(malformed.unavailableReason, /could not be parsed/)
      assert.equal(empty.status, 'no-information')
      assert.equal(empty.contacts.emails.status, 'not-available')
      assert.equal(empty.contacts.phones.status, 'not-available')
      assert.equal(empty.contacts.emails.fields.length, 0)
    },
    async function discoveryProvenanceConfidenceAndTimestampArePresent() {
      const result = discoverFixture(fixtures.organization)
      const fields = [
        ...result.metadata,
        ...result.structuredBusinessFields,
        ...result.contacts.businessName.fields,
        ...result.contacts.emails.fields,
        ...result.contacts.phones.fields,
        ...result.contacts.websites.fields,
        ...result.contacts.socialLinks.fields,
      ]

      assert.ok(fields.length > 0)
      for (const field of fields) {
        assert.ok(field.value)
        assert.ok(field.sourceUrl)
        assert.ok(field.sourceType)
        assert.ok(field.sourceLocation)
        assert.ok(field.evidenceReference)
        assert.ok(field.evidence.length > 0)
        assert.ok(field.confidence > 0 && field.confidence < 1)
        assert.ok(field.confidence <= 0.96)
        assert.equal(
          'discoveredAt' in field ? field.discoveredAt : field.extractedAt,
          discoveredAt,
        )
      }
    },
    async function visibleRepeatedCardsBecomeIndependentDeduplicatedLeads() {
      const snapshot = readFixture(fixtures.multiLeadCards)
      const result = discoverPage(snapshot, discoveredAt)
      assert.equal(snapshot.listingCards.length, 6)
      assert.equal(JSON.stringify(snapshot).includes('secret@hidden.example'), false)
      assert.equal(result.leads.length, 3)
      assert.deepEqual(result.leads.map((lead) => lead.name), [
        'WordPress website redesign',
        'React frontend developer',
        'Harbor Cafe',
      ])
      assert.equal(result.leads[0]?.category, 'buyer-request')
      assert.equal(result.leads[0]?.opportunityClassification, 'wordpress')
      assert.equal(result.leads[0]?.budget, '$1,200-$2,000')
      assert.deepEqual(result.leads[0]?.publicEmails, [])
      assert.equal(JSON.stringify(result.leads[0]).includes('private@project.example'), false)
      assert.equal(JSON.stringify(result.leads[0]).includes('555-010-0198'), false)
      assert.equal(result.leads[1]?.category, 'job-opportunity')
      assert.equal(result.leads[1]?.location, 'Toronto')
      assert.equal(result.leads[2]?.category, 'potential-website-client')
      assert.equal(result.leads[2]?.businessName, 'Harbor Cafe')
      assert.deepEqual(result.leads[2]?.publicEmails, ['hello@harbor-cafe.example'])
      assert.deepEqual(result.leads[2]?.publicPhones, ['+15550100100'])
      assert.equal(result.leads[2]?.publicWhatsApp, '15550100100')
      assert.equal(JSON.stringify(result.leads[2]).includes('Private message'), false)
      assert.equal(result.leads[2]?.publicSocialProfiles[0]?.platform, 'linkedin')
      assert.equal(result.leads[2]?.websiteUrl, 'https://harbor-cafe.example/')
      assert.ok(result.leads[2]?.contactProvenance.some((contact) =>
        contact.type === 'email'
        && contact.sourceUrl === 'https://directory.example/clients'
        && contact.extractionMethod
        && contact.evidence.length > 0
        && contact.discoveredAt === discoveredAt))
      assert.ok(result.leads[2]?.contactProvenance.some((contact) =>
        contact.type === 'whatsapp'
        && contact.extractionMethod === 'visible-whatsapp-link'
        && contact.sourceType === 'visible-anchor'))
    },
    async function leadEvidenceScoringAndDeduplicationRemainTransparent() {
      const result = discoverFixture(fixtures.multiLeadCards)
      const businessLead = result.leads.find((lead) => lead.name === 'Harbor Cafe')
      assert.ok(businessLead)
      assert.ok(businessLead.evidence.length >= 4)
      assert.ok(businessLead.evidence.every((item) => item.sourceLocation))
      assert.ok(businessLead.scoreReasons.some((reason) => reason.includes('Service evidence')))
      assert.ok(businessLead.scoreReasons.some((reason) => reason.includes('Public business contact')))
      assert.ok(businessLead.leadScore >= 70 && businessLead.leadScore <= 100)
      assert.ok(businessLead.confidence > 0 && businessLead.confidence <= 0.9)
      assert.equal(businessLead.discoveredAt, discoveredAt)
      assert.equal(businessLead.originalUrl, 'https://directory.example/businesses/harbor-cafe')
      assert.equal(result.status, 'discovered')
    },
    async function leadRuntimeSchemaRejectsUnsafeUrlsAndMalformedContacts() {
      const lead = discoverFixture(fixtures.multiLeadCards).leads[0]
      assert.ok(leadRecordSchema.safeParse(lead).success)
      assert.equal(leadRecordSchema.safeParse({
        ...lead,
        originalUrl: 'https://user:password@directory.example/private',
      }).success, false)
      assert.equal(leadRecordSchema.safeParse({
        ...lead,
        sourceUrl: 'http://directory.example/clients',
      }).success, false)
      assert.equal(leadRecordSchema.safeParse({
        ...lead,
        publicPhones: ['not a phone number'],
      }).success, false)
    },
    async function privateAndUnsupportedSnapshotsNeverReturnLeadCards() {
      const snapshot = readFixture(fixtures.multiLeadCards)
      const privateResult = discoverPage({
        ...snapshot,
        pageContext: 'private-or-authenticated',
      }, discoveredAt)
      const originMismatch = discoverPage({
        ...snapshot,
        expectedOriginMatches: false,
      }, discoveredAt)
      assert.deepEqual(privateResult.leads, [])
      assert.deepEqual(originMismatch.leads, [])
      assert.equal(privateResult.status, 'unsupported')
    },
    async function privateAndOriginMismatchSnapshotsReturnNoDiscoveryData() {
      const fixture = fixtures.organization
      const snapshot = readFixture(fixture)
      const privateResult = discoverPage({
        ...snapshot,
        pageContext: 'private-or-authenticated',
        metadata: [],
        structuredObservations: [],
        visibleText: '',
        headings: [],
        links: [],
      }, discoveredAt)
      const changedOrigin = discoverPage({
        ...snapshot,
        expectedOriginMatches: false,
      }, discoveredAt)

      assert.equal(privateResult.status, 'unsupported')
      assert.equal(privateResult.metadata.length, 0)
      assert.equal(privateResult.contacts.emails.fields.length, 0)
      assert.equal(changedOrigin.status, 'unsupported')
      assert.equal(changedOrigin.structuredBusinessFields.length, 0)
    },
  ]

  for (const check of checks) {
    await check()
    console.log(`PASS ${check.name}`)
  }

  console.log(`\n${checks.length} page discovery tests passed.`)
} finally {
  restoreLocation()
  await server.close()
}
