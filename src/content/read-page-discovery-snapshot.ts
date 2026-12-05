import type {
  ListingCardObservation,
  MetadataFieldType,
  MetadataObservation,
  PageDiscoverySnapshot,
  StructuredDataObservation,
  StructuredDataStatus,
} from '../discovery/types'
import type { PageContextStatus } from '../scanner/types'

export function readPageDiscoverySnapshot(
  expectedOrigin: string,
  expectedSourceUrl: string,
  page: Document = document,
): PageDiscoverySnapshot {
  const privateRoutePattern =
    /(?:^|\/)(?:account|admin|auth|billing|checkout|dashboard|inbox|login|members?|messages|my-(?:account|dashboard|profile|settings)|oauth|orders|password|portal|private|profile|register|reset|settings|sign-in|sign-up|signin|signup|sso|workspace)(?:\/|$)/i
  const authenticatedControlPattern =
    /\b(?:log\s*out|sign\s*out|log\s*off|my\s+account|account(?:\s+settings|\s+menu)?|my\s+profile|profile\s+menu|my\s+dashboard|switch\s+(?:account|user)|user\s+menu|member\s+menu)\b/i
  const businessTypes = new Set([
    'organization',
    'localbusiness',
    'professionalservice',
    'store',
    'restaurant',
    'medicalbusiness',
    'corporation',
    'dentist',
    'hotel',
    'legalservice',
    'autodealer',
  ])
  const addressProperties = new Set([
    'streetaddress',
    'addresslocality',
    'addressregion',
    'postalcode',
    'addresscountry',
  ])
  const emptySnapshot = (
    sourceUrl: string,
    domain: string,
    expectedOriginMatches: boolean,
    pageContext: PageContextStatus,
    pageTypeMarker: string | null,
    reason: string,
  ): PageDiscoverySnapshot => ({
    pageTitle: null,
    sourceUrl,
    domain,
    expectedOriginMatches,
    pageType: 'general-page',
    visibleText: '',
    headings: [],
    links: [],
    pageContext,
    pageTypeMarker,
    reason,
    metadata: [],
    structuredObservations: [],
    listingCards: [],
    structuredDataStatus: 'none',
    businessContextEvidence: null,
  })
  const samePageLocation = (left: string, right: string): boolean => {
    try {
      const leftUrl = new URL(left)
      const rightUrl = new URL(right)
      return (
        leftUrl.origin === rightUrl.origin &&
        leftUrl.pathname === rightUrl.pathname &&
        leftUrl.search === rightUrl.search
      )
    } catch {
      return false
    }
  }
  const isVisible = (element: Element): boolean => {
    if (element.getClientRects().length === 0) {
      return false
    }

    let current: Element | null = element
    while (current) {
      if (
        current.hasAttribute('hidden') ||
        current.getAttribute('aria-hidden') === 'true'
      ) {
        return false
      }

      const style = page.defaultView?.getComputedStyle(current)
      if (
        style?.display === 'none' ||
        style?.visibility === 'hidden' ||
        style?.opacity === '0'
      ) {
        return false
      }
      current = current.parentElement
    }
    return true
  }
  const cleanText = (value: string): string => value.replace(/\s+/g, ' ').trim()
  const displayTypeName = (value: string): string =>
    value.trim().split(/[\s/]+/).filter(Boolean).pop()?.split(':').pop() ?? value.trim()
  const lastTypeName = (value: string): string =>
    displayTypeName(value).toLowerCase()
  const isBusinessType = (value: string): boolean =>
    businessTypes.has(lastTypeName(value))
  const hasSchemaType = (
    record: Record<string, unknown>,
    expectedType: string,
  ): boolean =>
    stringValues(record['@type']).some(
      (type) => lastTypeName(type) === expectedType.toLowerCase(),
    )
  const asRecord = (value: unknown): Record<string, unknown> | null =>
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null
  const stringValues = (value: unknown): string[] => {
    if (typeof value === 'string') {
      return [value]
    }
    if (Array.isArray(value)) {
      return value.flatMap(stringValues)
    }
    const record = asRecord(value)
    if (record) {
      const nested = record['@id'] ?? record['@value'] ?? record.url
      return nested === undefined ? [] : stringValues(nested)
    }
    return []
  }

  const sourceUrl = location.href
  const domain = location.hostname.toLowerCase().replace(/\.$/, '')
  const expectedOriginMatches =
    location.protocol === 'https:' && location.origin === expectedOrigin
  if (!expectedOriginMatches || !samePageLocation(sourceUrl, expectedSourceUrl)) {
    return emptySnapshot(
      sourceUrl,
      domain,
      expectedOriginMatches,
      'origin-mismatch',
      null,
      'The active page changed after eligibility was checked.',
    )
  }

  if (
    privateRoutePattern.test(location.pathname) ||
    privateRoutePattern.test(location.hash.slice(1))
  ) {
    return emptySnapshot(
      sourceUrl,
      domain,
      expectedOriginMatches,
      'private-or-authenticated',
      null,
      'The active page is on an ambiguous private route.',
    )
  }
  if (!page.body) {
    return emptySnapshot(
      sourceUrl,
      domain,
      expectedOriginMatches,
      'unreadable',
      null,
      'The page has no readable document body.',
    )
  }

  const hasVisiblePasswordField = Array.from(
    page.querySelectorAll<HTMLInputElement>('input[type="password"]'),
  ).some(isVisible)
  const hasAuthenticatedControl = Array.from(
    page.querySelectorAll<HTMLElement>('a[href], button, [role="button"]'),
  ).some((element) => {
    const label = [
      element.innerText,
      element.getAttribute('aria-label'),
      element.getAttribute('title'),
    ].filter(Boolean).join(' ')
    return isVisible(element) && authenticatedControlPattern.test(label)
  })
  if (hasVisiblePasswordField || hasAuthenticatedControl) {
    return emptySnapshot(
      sourceUrl,
      domain,
      expectedOriginMatches,
      'private-or-authenticated',
      null,
      'Visible authentication or account controls appeared before page reading.',
    )
  }

  const pageTypeMarker =
    page.querySelector<HTMLMetaElement>('meta[name="leadscope-page-type"]')
      ?.content?.trim() || null
  if (pageTypeMarker && pageTypeMarker !== 'general-page') {
    return emptySnapshot(
      sourceUrl,
      domain,
      expectedOriginMatches,
      'unsupported-page-type',
      pageTypeMarker,
      'The page type changed or is not supported by the generic adapter.',
    )
  }

  const metadata: MetadataObservation[] = []
  const addMetadata = (
    type: MetadataFieldType,
    value: string | null | undefined,
    sourceType: MetadataObservation['sourceType'],
    sourceLocation: string,
  ) => {
    const cleaned = value ? cleanText(value).slice(0, 1000) : ''
    if (cleaned) {
      metadata.push({ type, value: cleaned, sourceType, sourceLocation })
    }
  }
  addMetadata('page-title', page.title, 'document-title', 'document.title')

  const metadataTypes = new Map<string, MetadataFieldType>([
    ['description', 'meta-description'],
    ['og:title', 'og-title'],
    ['og:description', 'og-description'],
    ['og:url', 'og-url'],
    ['og:site_name', 'og-site-name'],
    ['twitter:title', 'twitter-title'],
    ['twitter:description', 'twitter-description'],
    ['twitter:url', 'twitter-url'],
    ['twitter:site', 'twitter-site'],
    ['application-name', 'application-name'],
  ])
  for (const element of Array.from(page.querySelectorAll<HTMLMetaElement>('meta[name], meta[property]')).slice(0, 100)) {
    const key = (
      element.getAttribute('property') ??
      element.getAttribute('name') ??
      ''
    ).trim().toLowerCase()
    const type = metadataTypes.get(key)
    if (!type) {
      continue
    }
    addMetadata(
      type,
      element.getAttribute('content') ?? element.content,
      'meta-tag',
      `meta[${key.includes(':') ? 'property' : 'name'}="${key}"]`,
    )
  }
  for (const element of Array.from(page.querySelectorAll<HTMLLinkElement>('link[rel~="canonical"][href]')).slice(0, 5)) {
    if (element.getAttribute('rel')?.toLowerCase().split(/\s+/).includes('canonical')) {
      addMetadata(
        'canonical-url',
        element.getAttribute('href') ?? element.href,
        'canonical-link',
        'link[rel~="canonical"][href]',
      )
    }
  }

  const structuredObservations: StructuredDataObservation[] = []
  const pendingPersonObservations: Array<{
    record: Record<string, unknown>
    property: 'email' | 'telephone'
    type: 'email' | 'phone'
    path: string
  }> = []
  let malformedStructuredData = false
  let businessContextEvidence: string | null = null
  const addStructured = (
    type: StructuredDataObservation['type'],
    value: string,
    entityType: string,
    sourceType: StructuredDataObservation['sourceType'],
    sourceLocation: string,
    evidenceReference: string,
  ) => {
    const cleaned = cleanText(value).slice(0, 1000)
    if (!cleaned || structuredObservations.length >= 500) {
      return
    }
    structuredObservations.push({
      type,
      value: cleaned,
      entityType,
      sourceType,
      sourceLocation,
      evidenceReference,
    })
  }
  const collectJsonProperty = (
    record: Record<string, unknown>,
    property: string,
    targetType: StructuredDataObservation['type'],
    entityType: string,
    path: string,
  ) => {
    const values = stringValues(record[property])
    values.slice(0, 10).forEach((value, index) => {
      addStructured(
        targetType,
        value,
        entityType,
        'json-ld',
        `${path}.${property}`,
        `${path}.${property}[${index}]`,
      )
    })
  }
  const collectJsonPersonProperty = (
    record: Record<string, unknown>,
    property: 'email' | 'telephone',
    targetType: 'email' | 'phone',
    path: string,
  ) => {
    if (pendingPersonObservations.length < 500) {
      pendingPersonObservations.push({
        record,
        property,
        type: targetType,
        path,
      })
    }
  }
  const collectJsonBusiness = (
    record: Record<string, unknown>,
    typeName: string,
    path: string,
  ) => {
    const entityType = typeName || 'Organization'
    const businessEvidence = `Schema.org ${entityType} at ${path}`
    businessContextEvidence ??= businessEvidence
    addStructured(
      'business-type',
      entityType,
      entityType,
      'json-ld',
      `${path}.@type`,
      `${path}.@type`,
    )
    collectJsonProperty(record, 'name', 'business-name', entityType, path)
    collectJsonProperty(record, 'email', 'email', entityType, path)
    collectJsonProperty(record, 'telephone', 'phone', entityType, path)
    collectJsonProperty(record, 'url', 'website', entityType, path)
    collectJsonProperty(record, 'sameAs', 'social-link', entityType, path)
    const addresses = record.address
    if (typeof addresses === 'string') {
      collectJsonProperty(record, 'address', 'address', entityType, path)
    } else {
      const addressList = Array.isArray(addresses) ? addresses : [addresses]
      addressList.forEach((address, index) => {
        const addressRecord = asRecord(address)
        if (!addressRecord) {
          return
        }
        const parts = [
          'streetAddress',
          'addressLocality',
          'addressRegion',
          'postalCode',
          'addressCountry',
        ].flatMap((key) => stringValues(addressRecord[key]))
        if (parts.length > 0) {
          addStructured(
            'address',
            parts.join(', '),
            entityType,
            'json-ld',
            `${path}.address[${index}]`,
            `${path}.address[${index}]`,
          )
        }
      })
    }
    const contactPoints = Array.isArray(record.contactPoint)
      ? record.contactPoint
      : [record.contactPoint]
    contactPoints.forEach((contactPoint, index) => {
      const point = asRecord(contactPoint)
      if (!point || !hasSchemaType(point, 'ContactPoint')) {
        return
      }
      const pointPath = `${path}.contactPoint[${index}]`
      collectJsonProperty(point, 'email', 'email', 'ContactPoint', pointPath)
      collectJsonProperty(point, 'telephone', 'phone', 'ContactPoint', pointPath)
      collectJsonProperty(point, 'url', 'website', 'ContactPoint', pointPath)
      collectJsonProperty(point, 'sameAs', 'social-link', 'ContactPoint', pointPath)
      const person = asRecord(point.person)
      if (person && hasSchemaType(person, 'Person')) {
        collectJsonPersonProperty(person, 'email', 'email', `${pointPath}.person`)
        collectJsonPersonProperty(person, 'telephone', 'phone', `${pointPath}.person`)
      }
    })
  }
  const visitJson = (value: unknown, path: string, depth: number) => {
    if (depth > 12) {
      return
    }
    if (Array.isArray(value)) {
      value.slice(0, 100).forEach((item, index) => visitJson(item, `${path}[${index}]`, depth + 1))
      return
    }
    const record = asRecord(value)
    if (!record) {
      return
    }
    const types = stringValues(record['@type'])
    const businessType = types.find(isBusinessType)
    if (businessType) {
      collectJsonBusiness(record, displayTypeName(businessType), path)
    }
    for (const [key, nested] of Object.entries(record)) {
      if (key !== '@context' && nested && typeof nested === 'object') {
        visitJson(nested, `${path}.${key}`, depth + 1)
      }
    }
  }

  const jsonLdScripts = Array.from(
    page.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]'),
  ).slice(0, 20)
  for (const [index, script] of jsonLdScripts.entries()) {
    const scriptText = script.textContent?.trim() ?? ''
    if (!scriptText || scriptText.length > 100_000) {
      malformedStructuredData = true
      continue
    }
    try {
      visitJson(JSON.parse(scriptText) as unknown, `script[type="application/ld+json"][${index}]`, 0)
    } catch {
      malformedStructuredData = true
    }
  }

  const readMarkupValue = (element: Element, property: string): string | null => {
    const tagName = element.tagName.toLowerCase()
    const href = element.getAttribute('href') ?? ''
    if (property === 'email' && href.toLowerCase().startsWith('mailto:')) {
      return href.slice(7).split('?')[0] ?? null
    }
    if ((property === 'telephone' || property === 'phone') && href.toLowerCase().startsWith('tel:')) {
      return href.slice(4).split(/[?;]/, 1)[0] ?? null
    }
    if ((property === 'url' || property === 'sameas') && tagName === 'a') {
      return href || null
    }
    return cleanText((element as HTMLElement).innerText ?? '')
  }
  const collectMarkupEntity = (
    root: Element,
    typeName: string,
    sourceType: 'microdata' | 'rdfa',
    sourceIndex: number,
  ) => {
    const entityType = lastTypeName(typeName)
    const rootLocation = sourceType === 'microdata'
      ? `[itemscope][itemtype][${sourceIndex}]`
      : `[typeof][${sourceIndex}]`
    const propertySelector = sourceType === 'microdata' ? '[itemprop]' : '[property]'
    const propertyElements = Array.from(root.querySelectorAll(propertySelector)).slice(0, 300)
    const propertyName = (element: Element): string => {
      const raw = element.getAttribute(sourceType === 'microdata' ? 'itemprop' : 'property') ?? ''
      return raw.trim().split(/\s+/).map(lastTypeName).find(Boolean) ?? ''
    }
    const allowedProperties = new Map<string, StructuredDataObservation['type']>([
      ['name', 'business-name'],
      ['email', 'email'],
      ['telephone', 'phone'],
      ['phone', 'phone'],
      ['url', 'website'],
      ['sameas', 'social-link'],
    ])
    const hasSafeBusinessRelation = (element: Element): boolean => {
      let current = element.parentElement
      while (current && current !== root) {
        const nestedScope = sourceType === 'microdata'
          ? current.hasAttribute('itemscope')
          : current.hasAttribute('typeof')
        if (nestedScope) {
          const relation = current.getAttribute(sourceType === 'microdata' ? 'itemprop' : 'property') ?? ''
          if (!relation.split(/\s+/).some((part) => lastTypeName(part) === 'contactpoint')) {
            return false
          }
        }
        current = current.parentElement
      }
      return current === root
    }
    const readAddress = (element: Element): string => {
      const nestedAddress = Array.from(element.querySelectorAll(
        sourceType === 'microdata' ? '[itemprop]' : '[property]',
      ))
        .filter((child) => isVisible(child) && addressProperties.has(propertyName(child)))
        .map((child) => readMarkupValue(child, propertyName(child)) ?? '')
        .filter(Boolean)
      return nestedAddress.length > 0
        ? nestedAddress.join(', ')
        : readMarkupValue(element, 'address') ?? ''
    }

    addStructured(
      'business-type',
      typeName,
      entityType,
      sourceType,
      `${rootLocation}.@type`,
      `${rootLocation}.@type`,
    )
    businessContextEvidence ??= `Schema.org ${entityType} in ${sourceType} markup`
    for (const element of propertyElements) {
      if (!isVisible(element) || !hasSafeBusinessRelation(element)) {
        continue
      }
      const property = propertyName(element)
      if (property === 'address') {
        addStructured(
          'address',
          readAddress(element),
          entityType,
          sourceType,
          `${rootLocation}[${property}]`,
          `${rootLocation}[${property}]`,
        )
        continue
      }
      const targetType = allowedProperties.get(property)
      if (targetType) {
        addStructured(
          targetType,
          readMarkupValue(element, property) ?? '',
          entityType,
          sourceType,
          `${rootLocation}[${property}]`,
          `${rootLocation}[${property}]`,
        )
      }
    }
  }

  const microdataRoots = Array.from(
    page.querySelectorAll('[itemscope][itemtype]'),
  ).slice(0, 100)
  microdataRoots.forEach((root, index) => {
    if (!isVisible(root)) {
      return
    }
    const typeName = (root.getAttribute('itemtype') ?? '')
      .split(/\s+/).find(isBusinessType)
    if (typeName) {
      collectMarkupEntity(root, typeName, 'microdata', index)
    }
  })

  const rdfaRoots = Array.from(page.querySelectorAll('[typeof]')).slice(0, 100)
  rdfaRoots.forEach((root, index) => {
    if (!isVisible(root)) {
      return
    }
    const typeName = (root.getAttribute('typeof') ?? '')
      .split(/\s+/).find(isBusinessType)
    if (typeName) {
      collectMarkupEntity(root, typeName, 'rdfa', index)
    }
  })

  const skipTags = new Set([
    'script',
    'style',
    'noscript',
    'template',
    'svg',
    'canvas',
    'iframe',
  ])
  const walker = page.createTreeWalker(page.body, 4)
  const textParts: string[] = []
  let visibleCharacterCount = 0
  let visitedTextNodeCount = 0
  let textNode: Node | null
  while ((textNode = walker.nextNode()) && visitedTextNodeCount < 20_000) {
    visitedTextNodeCount += 1
    let parent = textNode.parentElement
    let shouldSkip = false
    while (parent) {
      if (skipTags.has(parent.tagName.toLowerCase()) || !isVisible(parent)) {
        shouldSkip = true
        break
      }
      parent = parent.parentElement
    }
    const text = cleanText(textNode.nodeValue ?? '')
    if (!shouldSkip && text && visibleCharacterCount < 50_000) {
      const remainingLength = 50_000 - visibleCharacterCount
      const visibleTextPart = text.slice(0, remainingLength)
      textParts.push(visibleTextPart)
      visibleCharacterCount += visibleTextPart.length
    }
    if (visibleCharacterCount >= 50_000) {
      break
    }
  }
  const visibleText = textParts.join(' ').slice(0, 50_000)
  const headings = Array.from(page.querySelectorAll<HTMLElement>('h1, h2'))
    .filter(isVisible)
    .map((heading) => ({
      level: heading.tagName.toLowerCase() === 'h1' ? 1 as const : 2 as const,
      text: cleanText(heading.innerText).slice(0, 160),
    }))
    .filter((heading) => heading.text)
    .filter((heading, index, values) =>
      values.findIndex((value) => value.text === heading.text) === index)
    .slice(0, 100)
  const links = Array.from(page.querySelectorAll<HTMLAnchorElement>('a[href]'))
    .filter(isVisible)
    .map((link) => ({
      href: link.getAttribute('href') ?? link.href,
      text: cleanText(link.innerText).slice(0, 240),
    }))
    .filter((link) => link.href)
    .slice(0, 500)

  const cardGroups = new Map<Element, Map<string, Element[]>>()
  const cardElements = Array.from(
    page.querySelectorAll<HTMLElement>('article, li, [role="listitem"], div[class]'),
  ).slice(0, 2_000)
  for (const element of cardElements) {
    if (!isVisible(element) || !element.parentElement) {
      continue
    }

    const tagName = element.tagName.toLowerCase()
    const role = element.getAttribute('role')
    const classNames = typeof element.className === 'string'
      ? element.className.slice(0, 500).trim().split(/\s+/).filter(Boolean).slice(0, 4)
      : []
    const signature = tagName === 'article'
      ? 'article'
      : tagName === 'li'
        ? 'li'
        : role === 'listitem'
          ? 'role:listitem'
          : classNames.length > 0
            ? `div.${classNames.join('.')}`
            : ''
    if (!signature) {
      continue
    }

    const groups = cardGroups.get(element.parentElement) ?? new Map<string, Element[]>()
    const siblings = groups.get(signature) ?? []
    siblings.push(element)
    groups.set(signature, siblings)
    cardGroups.set(element.parentElement, groups)
  }

  const candidateElements = [...cardGroups.values()]
    .flatMap((groups) => [...groups.values()].filter((siblings) => siblings.length >= 2).flat())
    .sort((left, right) => {
      const depth = (element: Element): number => {
        let current: Element | null = element
        let value = 0
        while (current) {
          value += 1
          current = current.parentElement
        }
        return value
      }
      return depth(left) - depth(right)
    })
  const selectedElements: Element[] = []
  const listingCards: ListingCardObservation[] = []
  for (const element of candidateElements) {
    let ancestor = element.parentElement
    let isNestedInSelectedCard = false
    while (ancestor) {
      if (selectedElements.includes(ancestor)) {
        isNestedInSelectedCard = true
        break
      }
      ancestor = ancestor.parentElement
    }
    if (isNestedInSelectedCard || listingCards.length >= 100) {
      continue
    }

    const visibleCardText = cleanText(
      ((element as HTMLElement).innerText ?? '').slice(0, 8_000),
    ).slice(0, 2_000)
    const cardLinks = Array.from(element.querySelectorAll<HTMLAnchorElement>('a[href]'))
      .slice(0, 100)
      .filter(isVisible)
      .map((link) => ({
        href: (link.href || link.getAttribute('href') || '').slice(0, 2_048),
        text: cleanText(link.innerText.slice(0, 500)).slice(0, 160),
      }))
      .filter((link) => link.href)
      .slice(0, 20)
    const title = Array.from(element.querySelectorAll<HTMLElement>('h1, h2, h3, h4'))
      .slice(0, 10)
      .filter(isVisible)
      .map((heading) => cleanText(heading.innerText.slice(0, 500)))
      .find(Boolean)
      ?? cardLinks.map((link) => link.text).find(Boolean)
      ?? ''
    if (visibleCardText.length < 20 || title.length < 2 || cardLinks.length === 0) {
      continue
    }

    selectedElements.push(element)
    const tagName = element.tagName.toLowerCase()
    const classNames = typeof (element as HTMLElement).className === 'string'
      ? (element as HTMLElement).className.slice(0, 500).trim().split(/\s+/).filter(Boolean).slice(0, 4)
      : []
    const sourceLocation = classNames.length > 0
      ? `${tagName}.${classNames.join('.')}`
      : tagName
    const evidenceReference = `visible-card:${listingCards.length + 1}`
    listingCards.push({
      title: title.slice(0, 180),
      text: visibleCardText,
      sourceLocation,
      evidenceReference,
      links: cardLinks,
    })
  }

  const visibleSegments = [
    visibleText,
    ...links.flatMap((link) => [link.text, link.href]),
  ]
  for (const observation of pendingPersonObservations) {
    const values = stringValues(observation.record[observation.property]).slice(0, 10)
    values.forEach((value, index) => {
      const isPresented = observation.type === 'email'
        ? (() => {
          const email = value
            .replace(/^mailto:/i, '')
            .split('?')[0]
            ?.trim()
            .toLowerCase() ?? ''
          return email.length > 0 && visibleSegments.some((segment) =>
            segment.toLowerCase().includes(email))
        })()
        : (() => {
          const digits = value.replace(/\D/g, '')
          return digits.length >= 7 && visibleSegments.some((segment) =>
            segment.replace(/\D/g, '').includes(digits))
        })()
      if (isPresented) {
        addStructured(
          observation.type,
          value,
          'Person',
          'json-ld',
          `${observation.path}.${observation.property}`,
          `${observation.path}.${observation.property}[${index}]`,
        )
      }
    })
  }

  const hasObservations = structuredObservations.length > 0
  const structuredDataStatus: StructuredDataStatus = malformedStructuredData
    ? hasObservations ? 'partial' : 'malformed'
    : hasObservations
      ? 'available'
      : 'none'

  return {
    pageTitle: cleanText(page.title).slice(0, 200) || null,
    sourceUrl,
    domain,
    expectedOriginMatches,
    pageType: 'general-page',
    visibleText,
    headings,
    links,
    pageContext: 'public-candidate',
    pageTypeMarker,
    reason: null,
    metadata,
    structuredObservations,
    listingCards,
    structuredDataStatus,
    businessContextEvidence,
  }
}
