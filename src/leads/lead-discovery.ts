import {
  extractContactsFromPage,
  normalizePhoneNumber,
} from '../contacts/contact-extractor'
import type { ContactField } from '../contacts/types'
import type { ContactPageSnapshot } from '../contacts/types'
import type { EvidenceReference } from '../shared/evidence'
import type { ListingCardObservation, PageDiscoverySnapshot } from '../discovery/types'
import { createLeadIdentityKey } from './lead-identity'
import { leadRecordSchema, type LeadRecord } from './types'

const serviceRules = [
  { classification: 'wordpress', pattern: /\bwordpress\b/i },
  { classification: 'shopify', pattern: /\bshopify\b/i },
  { classification: 'squarespace', pattern: /\bsquarespace\b/i },
  { classification: 'wix', pattern: /\bwix\b/i },
  { classification: 'webflow', pattern: /\bwebflow\b/i },
  { classification: 'nextjs', pattern: /\bnext(?:\.js|js)\b/i },
  { classification: 'react', pattern: /\breact(?:\.js)?\b/i },
  { classification: 'frontend-development', pattern: /\bfront[- ]end\b/i },
  { classification: 'cms-development', pattern: /\b(?:cms|content management system)\b/i },
  {
    classification: 'website-development',
    pattern: /\b(?:website|web site|web development|web design|site redesign)\b/i,
  },
] as const

type ServiceClassification = (typeof serviceRules)[number]['classification']
type LeadCategory = LeadRecord['category']

interface ClassifiedCard {
  category: LeadCategory
  service: ServiceClassification | null
  hasBusinessContext: boolean
  hasIntent: boolean
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function validWebUrl(value: string, baseUrl: string): string | null {
  try {
    const url = new URL(value, baseUrl)
    if ((url.protocol !== 'http:' && url.protocol !== 'https:')
      || url.username
      || url.password
      || !url.hostname) {
      return null
    }
    return url.toString()
  } catch {
    return null
  }
}

function classifyCard(card: ListingCardObservation): ClassifiedCard | null {
  const text = `${card.title} ${card.text}`
  const service = serviceRules.find(({ pattern }) => pattern.test(text))?.classification ?? null
  const hasIndividualContext =
    /\b(?:personal profile|freelancer profile|individual profile|job seeker|candidate profile|resume|curriculum vitae)\b/i
      .test(text)
  const hasBusinessContext = !hasIndividualContext
    && /\b(?:business|company|agency|studio|shop|store|restaurant|cafe|café|hotel|firm|startup|brand|clinic|consultancy|e-?commerce)\b/i
      .test(text)
  const isJob = /\b(?:hiring|job opening|job opportunity|vacancy|employment|position)\b/i
    .test(text)
  const hasBuyerIntent = /\b(?:buyer|looking for|seeking|need(?:s)?|want(?:s)?|request(?:ing)?)\b/i
    .test(text)
  const hasProjectIntent = /\b(?:project|freelance|gig|request for proposal|redesign|refresh)\b/i
    .test(text)
  const hasIntent = isJob || hasBuyerIntent || hasProjectIntent

  if (isJob && service) {
    return { category: 'job-opportunity', service, hasBusinessContext, hasIntent }
  }
  if (hasBusinessContext && service && hasIntent) {
    return { category: 'potential-website-client', service, hasBusinessContext, hasIntent }
  }
  if (hasBuyerIntent && service) {
    return { category: 'buyer-request', service, hasBusinessContext, hasIntent }
  }
  if (hasProjectIntent && service) {
    return { category: 'project-opportunity', service, hasBusinessContext, hasIntent }
  }
  if (hasBusinessContext) {
    return { category: 'business-listing', service, hasBusinessContext, hasIntent }
  }
  return null
}

function classifyIndustry(text: string): { industry?: string; businessType?: string } {
  if (/\b(?:restaurant|cafe|café|coffee shop)\b/i.test(text)) {
    return { industry: 'Food and hospitality', businessType: 'Restaurant' }
  }
  if (/\b(?:e-?commerce|online store|retail|shop)\b/i.test(text)) {
    return { industry: 'Retail and e-commerce', businessType: 'Retail business' }
  }
  if (/\b(?:agency|design studio|creative studio)\b/i.test(text)) {
    return { industry: 'Professional services', businessType: 'Agency or studio' }
  }
  if (/\b(?:startup|software company|technology company)\b/i.test(text)) {
    return { industry: 'Technology', businessType: 'Technology business' }
  }
  return {}
}

function findBudget(text: string): string | undefined {
  return text.match(
    /(?:\$\s?\d[\d,]*(?:\s*(?:-|to)\s*\$?\s?\d[\d,]*)?|\b(?:USD|CAD|AUD|EUR|GBP)\s?\d[\d,]*(?:\s*(?:-|to)\s*\d[\d,]*)?)/i,
  )?.[0]
}

function findLocation(text: string): string | undefined {
  return text.match(/\b(?:location|based in)\s*:\s*([^|•;,.]{2,120})/i)?.[1]?.trim()
}

function redactContactDetails(
  text: string,
  contacts: ReturnType<typeof extractContactsFromPage>,
): string {
  const values = [
    ...contacts.emails.fields.map((field) => field.value),
    ...contacts.phones.fields.map((field) => field.value),
  ]
  const redacted = values.reduce(
    (current, value) => current.replaceAll(value, '[contact omitted]'),
    text,
  )
  return redacted.replace(
    /\b[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\b/gi,
    '[contact omitted]',
  ).replace(
    /(^|[^\w$])(\+?\d(?:[\s().-]*\d){6,14})(?!\w)/g,
    '$1[contact omitted]',
  )
}

function findRequirement(text: string, service: ServiceClassification | null): string | undefined {
  if (!service) {
    return undefined
  }
  const servicePattern = serviceRules.find((rule) => rule.classification === service)?.pattern
  const sentence = text.split(/[.!?\n]+/)
    .map(cleanText)
    .find((part) => part.length > 0 && servicePattern?.test(part))
  return sentence?.slice(0, 500)
}

function findWhatsAppNumber(
  links: ListingCardObservation['links'],
): { phone: string; href: string; text: string } | undefined {
  for (const link of links) {
    try {
      const url = new URL(link.href)
      const host = url.hostname.toLowerCase().replace(/^www\./, '')
      if (url.protocol !== 'https:' || url.username || url.password) {
        continue
      }
      if (host !== 'wa.me' && host !== 'api.whatsapp.com') {
        continue
      }
      const rawPhone = host === 'wa.me'
        ? url.pathname.split('/').filter(Boolean)[0]
        : url.searchParams.get('phone') ?? undefined
      const phone = rawPhone ? normalizePhoneNumber(rawPhone) : null
      if (phone) {
        const href = host === 'wa.me'
          ? `https://wa.me/${phone.replace(/^\+/, '')}`
          : `https://api.whatsapp.com/send?phone=${encodeURIComponent(phone)}`
        return { phone, href, text: 'WhatsApp business contact link' }
      }
    } catch {
      continue
    }
  }
  return undefined
}

function deduplicateEvidence(
  references: readonly EvidenceReference[],
): EvidenceReference[] {
  const seen = new Set<string>()
  return references.filter((reference) => {
    const key = [
      reference.sourceType,
      reference.sourceLocation,
      reference.reference,
      reference.evidence,
    ].join('\u0000')
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values)]
}

function mergeContactProvenance(
  contacts: LeadRecord['contactProvenance'],
): LeadRecord['contactProvenance'] {
  const merged = new Map<string, LeadRecord['contactProvenance'][number]>()
  for (const contact of contacts) {
    const key = `${contact.type}:${contact.value}:${contact.sourceUrl}`
    const previous = merged.get(key)
    if (!previous) {
      merged.set(key, contact)
      continue
    }
    merged.set(key, {
      ...previous,
      evidence: deduplicateEvidence([...previous.evidence, ...contact.evidence]),
      confidence: Math.max(previous.confidence, contact.confidence),
    })
  }
  return [...merged.values()]
}

function contactProvenanceFromField(
  field: ContactField<'email' | 'phone' | 'social-link' | 'website'>,
): LeadRecord['contactProvenance'][number] {
  return {
    type: field.type === 'social-link' ? 'social-profile' : field.type,
    value: field.normalizedValue ?? field.value,
    sourceUrl: field.sourceUrl,
    extractionMethod: field.extractionMethod,
    sourceType: field.sourceType,
    sourceLocation: field.sourceLocation,
    evidenceReference: field.evidenceReference,
    evidence: [...field.evidence],
    confidence: field.confidence,
    discoveredAt: field.extractedAt,
  }
}

function contactSnapshot(
  card: ListingCardObservation,
  sourceUrl: string,
  domain: string,
): ContactPageSnapshot {
  return {
    pageTitle: card.title,
    sourceUrl,
    domain,
    expectedOriginMatches: true,
    pageType: 'business-page',
    visibleText: card.text,
    headings: [{ level: 1, text: card.title }],
    links: card.links,
  }
}

function buildLead(
  card: ListingCardObservation,
  discoveredAt: string,
  sourceUrl: string,
  sourceName: string,
): LeadRecord | null {
  const title = cleanText(card.title)
  const cardText = cleanText(card.text)
  if (title.length < 2 || !cardText) {
    return null
  }

  const validLinks = card.links.flatMap((link) => {
    const url = validWebUrl(link.href, sourceUrl)
    return url ? [{ url, sameOrigin: new URL(url).origin === new URL(sourceUrl).origin }] : []
  })
  const originalUrl = validLinks.find((link) => link.sameOrigin)?.url
    ?? validLinks[0]?.url
  if (!originalUrl) {
    return null
  }

  const classified = classifyCard(card)
  if (!classified) {
    return null
  }

  const source = new URL(sourceUrl)
  const detectedContacts = extractContactsFromPage(
    contactSnapshot(card, sourceUrl, source.hostname),
    'business-page',
    discoveredAt,
  )
  const businessContactResult = classified.hasBusinessContext
    ? detectedContacts
    : null
  const safeCardText = redactContactDetails(cardText, detectedContacts)
  const publicEmails = businessContactResult?.emails.fields.slice(0, 20).map((field) =>
    field.normalizedValue ?? field.value) ?? []
  const publicPhones = businessContactResult?.phones.fields.slice(0, 20).map((field) =>
    field.normalizedValue ?? field.value) ?? []
  const publicSocialProfiles = businessContactResult?.socialLinks.fields.flatMap((field) =>
    field.socialPlatform && field.normalizedValue
      ? [{ platform: field.socialPlatform, url: field.normalizedValue }]
      : []).slice(0, 20) ?? []
  const websiteUrl = businessContactResult?.websites.fields
    .map((field) => field.normalizedValue)
    .find((value): value is string => value !== null)
  const whatsAppContact = classified.hasBusinessContext
    ? findWhatsAppNumber(card.links)
    : undefined
  const publicWhatsApp = whatsAppContact?.phone
  const contactProvenance = mergeContactProvenance([
    ...(businessContactResult
      ? [
        ...businessContactResult.emails.fields,
        ...businessContactResult.phones.fields,
        ...businessContactResult.socialLinks.fields,
        ...businessContactResult.websites.fields,
      ].map(contactProvenanceFromField)
      : []),
    ...(whatsAppContact
      ? [{
        type: 'whatsapp' as const,
        value: whatsAppContact.phone,
        sourceUrl,
        extractionMethod: 'visible-whatsapp-link',
        sourceType: 'visible-anchor' as const,
        sourceLocation: `${card.sourceLocation} a[href]`,
        evidenceReference: `${card.evidenceReference}:whatsapp`,
        evidence: [{
          sourceType: 'visible-anchor' as const,
          sourceLocation: `${card.sourceLocation} a[href]`,
          reference: `${card.evidenceReference}:whatsapp`,
          evidence: `${whatsAppContact.text} ${whatsAppContact.href}`.trim(),
        }],
        confidence: 0.92,
        discoveredAt,
      }]
      : []),
  ])
  const budget = findBudget(cardText)
  const requirement = findRequirement(safeCardText, classified.service)
  const location = findLocation(safeCardText)
  const description = safeCardText === title
    ? undefined
    : safeCardText.replace(title, '').trim().slice(0, 2000) || undefined
  const industry = classifyIndustry(`${title} ${cardText}`)
  const dedupeKey = createLeadIdentityKey(sourceName, sourceUrl, originalUrl)
  const leadId = `lead:${encodeURIComponent(dedupeKey)}`

  const scoreReasons: string[] = []
  let leadScore = 0
  if (classified.service) {
    leadScore += 30
    scoreReasons.push(`Service evidence: ${classified.service} (+30)`)
  }
  if (classified.hasIntent) {
    leadScore += 25
    scoreReasons.push('Explicit project, buyer, or hiring intent (+25)')
  }
  if (budget) {
    leadScore += 15
    scoreReasons.push(`Budget is stated: ${budget} (+15)`)
  }
  if (classified.hasBusinessContext) {
    leadScore += 10
    scoreReasons.push('Business context is stated (+10)')
  }
  leadScore += 10
  scoreReasons.push('A visible profile or project link is available (+10)')
  if (publicEmails.length > 0 || publicPhones.length > 0 || publicWhatsApp) {
    leadScore += 10
    scoreReasons.push('Public business contact is visible (+10)')
  }

  let confidence = 0.55
  if (cardText.length >= 60) confidence += 0.1
  if (classified.hasIntent) confidence += 0.1
  if (classified.service) confidence += 0.1
  if (budget) confidence += 0.05
  confidence = Math.min(confidence, 0.9)

  const evidence: EvidenceReference[] = [
    {
      sourceType: 'visible-text',
      sourceLocation: card.sourceLocation,
      reference: card.evidenceReference,
      evidence: safeCardText,
    },
    {
      sourceType: 'visible-anchor',
      sourceLocation: `${card.sourceLocation} a[href]`,
      reference: `${card.evidenceReference}:profile`,
      evidence: originalUrl,
    },
    ...contactProvenance.flatMap((contact) => contact.evidence),
  ]

  const record = {
    leadId,
    name: title,
    platform: sourceName,
    sourceUrl,
    originalUrl,
    ...(
      classified.hasBusinessContext
        ? { businessName: businessContactResult?.businessName.fields[0]?.value ?? title }
        : {}),
    ...industry,
    ...(requirement ? { requirement } : {}),
    ...(description ? { description } : {}),
    ...(budget ? { budget } : {}),
    ...(location ? { location } : {}),
    publicEmails: uniqueStrings(publicEmails),
    publicPhones: uniqueStrings(publicPhones),
    ...(publicWhatsApp ? { publicWhatsApp } : {}),
    publicSocialProfiles,
    contactProvenance,
    ...(websiteUrl ? { websiteUrl } : {}),
    category: classified.category,
    opportunityClassification: classified.service ?? 'unclassified',
    leadScore: Math.min(leadScore, 100),
    scoreReasons,
    confidence,
    evidence: deduplicateEvidence(evidence),
    discoveredAt,
    dedupeKey,
  }
  return leadRecordSchema.parse(record)
}

function mergeDuplicate(previous: LeadRecord, next: LeadRecord): LeadRecord {
  const publicWhatsApp = previous.publicWhatsApp && next.publicWhatsApp
    && previous.publicWhatsApp !== next.publicWhatsApp
    ? undefined
    : previous.publicWhatsApp ?? next.publicWhatsApp
  return leadRecordSchema.parse({
    ...previous,
    publicWhatsApp,
    description: (next.description?.length ?? 0) > (previous.description?.length ?? 0)
      ? next.description
      : previous.description,
    publicEmails: uniqueStrings([...previous.publicEmails, ...next.publicEmails]),
    publicPhones: uniqueStrings([...previous.publicPhones, ...next.publicPhones]),
    ...(publicWhatsApp ? { publicWhatsApp } : {}),
    publicSocialProfiles: [
      ...new Map(
        [...previous.publicSocialProfiles, ...next.publicSocialProfiles]
          .map((profile) => [`${profile.platform}:${profile.url}`, profile]),
      ).values(),
    ],
    contactProvenance: mergeContactProvenance([
      ...previous.contactProvenance,
      ...next.contactProvenance,
    ]),
    leadScore: Math.max(previous.leadScore, next.leadScore),
    scoreReasons: uniqueStrings([...previous.scoreReasons, ...next.scoreReasons]),
    confidence: Math.max(previous.confidence, next.confidence),
    evidence: deduplicateEvidence([...previous.evidence, ...next.evidence]),
  })
}

export function discoverLeads(
  snapshot: PageDiscoverySnapshot,
  discoveredAt: string,
): LeadRecord[] {
  if (snapshot.pageContext !== 'public-candidate' || !snapshot.expectedOriginMatches) {
    return []
  }

  const sourceUrl = validWebUrl(snapshot.sourceUrl, snapshot.sourceUrl)
  if (!sourceUrl || new URL(sourceUrl).protocol !== 'https:') {
    return []
  }
  const sourceName = new URL(sourceUrl).hostname.toLowerCase()
  const leadsByKey = new Map<string, LeadRecord>()
  for (const card of snapshot.listingCards) {
    const lead = buildLead(card, discoveredAt, sourceUrl, sourceName)
    if (!lead) {
      continue
    }
    const previous = leadsByKey.get(lead.dedupeKey)
    leadsByKey.set(
      lead.dedupeKey,
      previous ? mergeDuplicate(previous, lead) : lead,
    )
  }
  return [...leadsByKey.values()]
}
