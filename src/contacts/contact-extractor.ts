import type { PageType } from '../scanner/types'
import type {
  ContactClassification,
  ContactExtractionResult,
  ContactField,
  ContactFieldGroup,
  ContactFieldType,
  ContactPageSnapshot,
  SocialPlatform,
} from './types'
import type {
  EvidenceReference,
  EvidenceSourceType,
} from '../shared/evidence'

const emailPattern = /\b[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+\b/gi
const emailValidationPattern = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i
const phonePattern = /(?:\+\d{1,3}[\s.-]*)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]+\d{3,4}(?:[\s.-]+\d{3,4})?/g
const phoneContextPattern = /\b(phone|telephone|tel|mobile|call|office|contact)\b/i
const genericNamePattern = /^(home|contact(?: us)?|about(?: us)?|welcome|services|our services|public demo contact page)$/i

interface NormalizedUrl {
  value: string
  hostname: string
}

interface Classification {
  value: ContactClassification
  confidence: number
  evidence: string | null
}

type ContactFieldGroups = Pick<
  ContactExtractionResult,
  'businessName' | 'emails' | 'phones' | 'websites' | 'socialLinks'
>

function emptyGroup<Type extends ContactFieldType>(): ContactFieldGroup<Type> {
  return { status: 'not-available', fields: [] }
}

function group<Type extends ContactFieldType>(
  fields: readonly ContactField<Type>[],
): ContactFieldGroup<Type> {
  return {
    status: fields.length > 0 ? 'available' : 'not-available',
    fields,
  }
}

function emptyGroups(): ContactFieldGroups {
  return {
    businessName: emptyGroup<'business-name'>(),
    emails: emptyGroup<'email'>(),
    phones: emptyGroup<'phone'>(),
    websites: emptyGroup<'website'>(),
    socialLinks: emptyGroup<'social-link'>(),
  }
}

export function unavailableContactExtraction(
  status: 'not-authorized' | 'invalid-source',
  reason: string,
): ContactExtractionResult {
  return {
    status,
    classification: 'unknown',
    classificationConfidence: 0,
    classificationEvidence: null,
    ...emptyGroups(),
    unavailableReason: reason,
  }
}

function validEmail(value: string): boolean {
  const normalized = value.trim().toLowerCase()
  if (!emailValidationPattern.test(normalized)) {
    return false
  }

  const [localPart, domain] = normalized.split('@')
  if (!localPart || !domain || localPart.startsWith('.') || localPart.endsWith('.')
    || localPart.includes('..')) {
    return false
  }

  const labels = domain.split('.')
  return labels.length >= 2
    && labels.every((label) => label.length > 0
      && label.length <= 63
      && !label.startsWith('-')
      && !label.endsWith('-'))
    && (labels[labels.length - 1]?.length ?? 0) >= 2
}

export function normalizeEmail(value: string): string | null {
  const trimmed = value.trim()
  return validEmail(trimmed) ? trimmed.toLowerCase() : null
}

function findEmailMatches(text: string): Array<{ value: string; index: number }> {
  const matches = [...text.matchAll(emailPattern)].map((match) => ({
    value: match[0].trim(),
    index: match.index ?? 0,
  }))
  emailPattern.lastIndex = 0
  return matches.filter(({ value }) => normalizeEmail(value) !== null)
}

function normalizedUrl(value: string, baseUrl: string): NormalizedUrl | null {
  try {
    const url = new URL(value, baseUrl)
    if ((url.protocol !== 'http:' && url.protocol !== 'https:')
      || url.username
      || url.password) {
      return null
    }

    url.hostname = url.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '')
    url.search = ''
    url.hash = ''
    if (url.pathname !== '/') {
      url.pathname = url.pathname.replace(/\/+$/, '') || '/'
    }

    return { value: url.toString(), hostname: url.hostname }
  } catch {
    return null
  }
}

export function normalizeContactUrl(value: string, baseUrl = value): string | null {
  return normalizedUrl(value, baseUrl)?.value ?? null
}

function normalizedSourceUrl(sourceUrl: string, domain: string): string | null {
  try {
    const url = new URL(sourceUrl)
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '')
    if ((url.protocol !== 'http:' && url.protocol !== 'https:')
      || hostname !== domain.toLowerCase().replace(/\.$/, '')) {
      return null
    }

    url.username = ''
    url.password = ''
    url.search = ''
    url.hash = ''
    return url.toString()
  } catch {
    return null
  }
}

export function identifySocialPlatform(hostname: string): SocialPlatform | null {
  const normalizedHostname = hostname.toLowerCase().replace(/\.$/, '')
  const socialDomains: ReadonlyArray<readonly [SocialPlatform, string]> = [
    ['linkedin', 'linkedin.com'],
    ['facebook', 'facebook.com'],
    ['instagram', 'instagram.com'],
    ['x', 'x.com'],
    ['x', 'twitter.com'],
    ['youtube', 'youtube.com'],
  ]

  return socialDomains.find(([, domain]) =>
    normalizedHostname === domain || normalizedHostname.endsWith(`.${domain}`),
  )?.[0] ?? null
}

function classifyContact(
  pageTitle: string,
  visibleText: string,
  headings: ContactPageSnapshot['headings'],
  pageType: PageType,
  businessContextEvidence: string | null | undefined,
): Classification {
  const headingText = `${pageTitle} ${headings.map((heading) => heading.text).join(' ')}`
  const evidenceText = `${headingText} ${visibleText}`
  const businessEvidence = businessContextEvidence
    ? 'public structured business entity'
    : pageType === 'business-page'
    ? 'approved business-page type'
    : /\b(business|company|studio|agency|llc|ltd|inc\.?|incorporated|corporation|sales team|customer support|office)\b/i
    .exec(headingText)?.[0] ?? null
  const individualEvidence = pageType === 'freelancer-profile'
    ? 'freelancer profile page type'
    : /\b(personal profile|personal contact|individual contact|freelancer profile)\b/i
      .exec(evidenceText)?.[0] ?? null

  if (businessEvidence && !individualEvidence) {
    return {
      value: 'business',
      confidence: pageType === 'business-page' ? 0.94 : 0.84,
      evidence: businessEvidence,
    }
  }
  if (individualEvidence && !businessEvidence) {
    return { value: 'individual', confidence: 0.84, evidence: individualEvidence }
  }
  return { value: 'unknown', confidence: 0, evidence: null }
}

function makeField<Type extends ContactFieldType>(
  values: Omit<ContactField<Type>, 'visibility' | 'classification'>,
  classification: ContactClassification,
): ContactField<Type> {
  return {
    ...values,
    visibility: 'public-visible',
    classification,
  }
}

function isWebsiteLabel(text: string): boolean {
  const normalized = text.trim().replace(/\s+/g, ' ')
  return /^(?:(?:official|company|business|our)\s+)?website$/i.test(normalized)
    || /^(?:visit|view)\s+(?:(?:our|the|official|company|business)\s+)?website$/i.test(normalized)
}

function isBusinessNameCandidate(value: string): boolean {
  const normalized = value.trim().replace(/\s+/g, ' ')
  return normalized.length > 1
    && normalized.length <= 120
    && !genericNamePattern.test(normalized)
    && !/[.!?,;:]/.test(normalized)
    && normalized.split(' ').length <= 6
}

function titleBusinessName(pageTitle: string): string | null {
  const titleBrand = pageTitle.split(/\s+(?:\||·|—|–|-)\s+/, 1)[0]?.trim() ?? ''
  if (isBusinessNameCandidate(titleBrand)) {
    return titleBrand
  }
  return isBusinessNameCandidate(pageTitle) ? pageTitle : null
}

function uniqueBy<T>(values: readonly T[], keyOf: (value: T) => string): T[] {
  const seen = new Set<string>()
  return values.filter((value) => {
    const key = keyOf(value)
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })
}

export function deduplicateEmails<Type extends { value: string }>(
  values: readonly Type[],
): Type[] {
  return uniqueBy(values.filter((value) => normalizeEmail(value.value) !== null),
    (value) => normalizeEmail(value.value) ?? value.value)
}

export function deduplicatePhones<Type extends { normalizedValue: string }>(
  values: readonly Type[],
): Type[] {
  return uniqueBy(values, (value) => value.normalizedValue)
}

export function deduplicateUrls<Type extends { normalizedValue: string }>(
  values: readonly Type[],
): Type[] {
  return uniqueBy(values, (value) => value.normalizedValue)
}

function makeEvidence(
  sourceType: EvidenceSourceType,
  sourceLocation: string,
  reference: string,
  evidence: string,
): EvidenceReference {
  return { sourceType, sourceLocation, reference, evidence }
}

function mergeCandidateEvidence<T extends {
  normalizedValue: string
  evidence: readonly EvidenceReference[]
  confidence: number
}>(candidates: readonly T[]): T[] {
  const merged = new Map<string, T>()
  for (const candidate of candidates) {
    const previous = merged.get(candidate.normalizedValue)
    if (!previous) {
      merged.set(candidate.normalizedValue, candidate)
      continue
    }

    const evidence = [...previous.evidence]
    for (const reference of candidate.evidence) {
      if (!evidence.some((item) =>
        item.sourceType === reference.sourceType
        && item.sourceLocation === reference.sourceLocation
        && item.reference === reference.reference
        && item.evidence === reference.evidence)) {
        evidence.push(reference)
      }
    }
    merged.set(candidate.normalizedValue, {
      ...previous,
      evidence,
      confidence: Math.min(0.97, Math.max(previous.confidence, candidate.confidence)),
    })
  }
  return [...merged.values()]
}

function emailValues(snapshot: ContactPageSnapshot, sourceUrl: string, extractedAt: string, classification: ContactClassification) {
  const candidates = [
    ...findEmailMatches(snapshot.visibleText).map(({ value, index }) => {
      return {
        value,
        normalizedValue: normalizeEmail(value) ?? value.toLowerCase(),
        extractionMethod: 'visible-page-text',
        confidence: 0.9,
        sourceType: 'visible-text' as const,
        sourceLocation: 'document.body',
        evidenceReference: `email:${index}`,
        evidence: [makeEvidence('visible-text', 'document.body', `email:${index}`, value)],
      }
    }),
    ...snapshot.links.flatMap((link) => {
      if (!link.href.toLowerCase().startsWith('mailto:')) {
        return []
      }

      const mailtoValue = link.href.slice('mailto:'.length).split('?')[0] ?? ''
      let decodedValue: string
      try {
        decodedValue = decodeURIComponent(mailtoValue)
      } catch {
        return []
      }

      return findEmailMatches(decodedValue).map(({ value, index }) => ({
        value,
        normalizedValue: normalizeEmail(value) ?? value.toLowerCase(),
        extractionMethod: 'visible-mailto-anchor',
        confidence: 0.96,
        sourceType: 'visible-anchor' as const,
        sourceLocation: 'a[href^="mailto:"]',
        evidenceReference: `mailto:${link.href}:${index}`,
        evidence: [makeEvidence(
          'visible-anchor',
          'a[href^="mailto:"]',
          `mailto:${link.href}:${index}`,
          `${link.text} ${value}`.trim(),
        )],
      }))
    }),
  ]

  return mergeCandidateEvidence(candidates)
    .map(({ value, normalizedValue, extractionMethod, confidence, sourceType, sourceLocation, evidenceReference, evidence }) => makeField<'email'>({
      type: 'email',
      value,
      normalizedValue,
      sourceUrl,
      extractionMethod,
      confidence,
      extractedAt,
      sourceType,
      sourceLocation,
      evidenceReference,
      evidence,
    }, classification))
}

function phoneCandidateIsValid(value: string, start: number, text: string): boolean {
  const digits = value.replace(/\D/g, '')
  if (digits.length < 7 || digits.length > 15 || /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(value.trim())) {
    return false
  }

  const surroundingText = text.slice(Math.max(0, start - 32), Math.min(text.length, start + value.length + 16))
  return value.trim().startsWith('+') || phoneContextPattern.test(surroundingText)
}

export function normalizePhoneNumber(value: string): string | null {
  const digits = value.replace(/\D/g, '')
  if (digits.length < 7 || digits.length > 15) {
    return null
  }
  return value.trim().startsWith('+') ? `+${digits}` : digits
}

function phoneValues(snapshot: ContactPageSnapshot, sourceUrl: string, extractedAt: string, classification: ContactClassification) {
  const candidates: Array<{
    value: string
    normalizedValue: string
    extractionMethod: string
    confidence: number
    sourceType: EvidenceSourceType
    sourceLocation: string
    evidenceReference: string
    evidence: readonly EvidenceReference[]
  }> = []

  phonePattern.lastIndex = 0
  for (const match of snapshot.visibleText.matchAll(phonePattern)) {
    const value = match[0]
    const start = match.index ?? 0
    const normalizedValue = normalizePhoneNumber(value)
    if (phoneCandidateIsValid(value, start, snapshot.visibleText) && normalizedValue) {
      candidates.push({
        value,
        normalizedValue,
        extractionMethod: 'visible-page-text',
        confidence: 0.86,
        sourceType: 'visible-text',
        sourceLocation: 'document.body',
        evidenceReference: `phone:${start}`,
        evidence: [makeEvidence('visible-text', 'document.body', `phone:${start}`, value)],
      })
    }
  }
  phonePattern.lastIndex = 0

  for (const link of snapshot.links) {
    if (!link.href.toLowerCase().startsWith('tel:')) {
      continue
    }
    const value = link.href.slice('tel:'.length).split(/[?;]/, 1)[0]?.trim() ?? ''
    const normalizedValue = normalizePhoneNumber(value)
    if (!phoneCandidateIsValid(value, 0, '') || !normalizedValue) {
      continue
    }
    candidates.push({
      value,
      normalizedValue,
      extractionMethod: 'visible-tel-anchor',
      confidence: 0.96,
      sourceType: 'visible-anchor',
      sourceLocation: 'a[href^="tel:"]',
      evidenceReference: `tel:${link.href}`,
      evidence: [makeEvidence(
        'visible-anchor',
        'a[href^="tel:"]',
        `tel:${link.href}`,
        `${link.text} ${value}`.trim(),
      )],
    })
  }

  return mergeCandidateEvidence(candidates)
    .map(({ value, normalizedValue, extractionMethod, confidence, sourceType, sourceLocation, evidenceReference, evidence }) => makeField<'phone'>({
      type: 'phone',
      value,
      normalizedValue,
      sourceUrl,
      extractionMethod,
      confidence,
      extractedAt,
      sourceType,
      sourceLocation,
      evidenceReference,
      evidence,
    }, classification))
}

export function extractContactsFromPage(
  snapshot: ContactPageSnapshot,
  pageType: PageType,
  extractedAt: string,
): ContactExtractionResult {
  const sourceUrl = snapshot.expectedOriginMatches
    ? normalizedSourceUrl(snapshot.sourceUrl, snapshot.domain)
    : null
  if (!sourceUrl) {
    return unavailableContactExtraction(
      'invalid-source',
      'Contact data was not used because the source URL or approved hostname was invalid.',
    )
  }
  if (snapshot.pageType !== pageType) {
    return unavailableContactExtraction(
      'invalid-source',
      'Contact data was not used because the page type did not match the approved scan.',
    )
  }

  const classification = classifyContact(
    snapshot.pageTitle ?? '',
    snapshot.visibleText,
    snapshot.headings,
    pageType,
    snapshot.businessContextEvidence,
  )
  const headings = snapshot.headings
    .map((heading) => ({
      level: heading.level,
      text: heading.text.trim().replace(/\s+/g, ' '),
    }))
    .filter(({ text }) => text.length > 1 && text.length <= 120 && !genericNamePattern.test(text))
    .sort((left, right) => left.level - right.level)
  const pageTitle = snapshot.pageTitle?.trim().replace(/\s+/g, ' ') ?? ''
  const businessHeading = headings.find(({ text }) => isBusinessNameCandidate(text))?.text
  const titleName = titleBusinessName(pageTitle)
  const businessNameValue = classification.value === 'business'
    ? businessHeading ?? titleName
    : null
  const businessName = businessNameValue
    ? [makeField<'business-name'>({
      type: 'business-name',
      value: businessNameValue,
      normalizedValue: null,
      sourceUrl,
      extractionMethod: businessHeading ? 'visible-business-heading' : 'page-title',
      confidence: businessHeading ? 0.9 : 0.68,
      extractedAt,
      sourceType: businessHeading ? 'visible-text' : 'document-title',
      sourceLocation: businessHeading ? 'h1, h2' : 'document.title',
      evidenceReference: businessHeading ? 'business-name-heading' : 'page-title',
      evidence: [makeEvidence(
        businessHeading ? 'visible-text' : 'document-title',
        businessHeading ? 'h1, h2' : 'document.title',
        businessHeading ? 'business-name-heading' : 'page-title',
        businessHeading ? businessNameValue : pageTitle,
      )],
    }, classification.value)]
    : []

  const emails = emailValues(snapshot, sourceUrl, extractedAt, classification.value)
  const phones = phoneValues(snapshot, sourceUrl, extractedAt, classification.value)
  const currentPageUrl = normalizedUrl(sourceUrl, sourceUrl)?.value ?? sourceUrl
  const websiteCandidates = snapshot.links.flatMap((link) => {
    if (!isWebsiteLabel(link.text)) {
      return []
    }
    const url = normalizedUrl(link.href, sourceUrl)
    if (!url || url.value === currentPageUrl || identifySocialPlatform(url.hostname)) {
      return []
    }
    return [{ ...link, url }]
  })
  const websites = mergeCandidateEvidence(websiteCandidates.map(({ text, url }, index) => ({
    value: url.value,
    normalizedValue: url.value,
    confidence: 0.9,
    sourceType: 'visible-anchor' as const,
    sourceLocation: 'a[href]',
    evidenceReference: `business-website:${index}`,
    evidence: [makeEvidence('visible-anchor', 'a[href]', `business-website:${index}`, text)],
  }))).map(({ value, normalizedValue, confidence, sourceType, sourceLocation, evidenceReference, evidence }) => makeField<'website'>({
      type: 'website',
      value,
      normalizedValue,
      sourceUrl,
      extractionMethod: 'visible-official-website-anchor',
      confidence,
      extractedAt,
      sourceType,
      sourceLocation,
      evidenceReference,
      evidence,
    }, classification.value))

  const socialCandidates = snapshot.links.flatMap((link, index) => {
    const url = normalizedUrl(link.href, sourceUrl)
    const platform = url ? identifySocialPlatform(url.hostname) : null
    return url && platform
      ? [{
        url,
        platform,
        value: url.value,
        normalizedValue: url.value,
        confidence: 0.96,
        sourceType: 'visible-anchor' as const,
        sourceLocation: 'a[href]',
        evidenceReference: `social-link:${index}`,
        evidence: [makeEvidence('visible-anchor', 'a[href]', `social-link:${index}`, link.text)],
      }]
      : []
  })
  const socialLinks = mergeCandidateEvidence(socialCandidates)
    .map(({ value, normalizedValue, platform, confidence, sourceType, sourceLocation, evidenceReference, evidence }) => makeField<'social-link'>({
      type: 'social-link',
      value,
      normalizedValue,
      sourceUrl,
      extractionMethod: 'visible-social-anchor',
      confidence,
      extractedAt,
      sourceType,
      sourceLocation,
      evidenceReference,
      evidence,
      socialPlatform: platform,
    }, classification.value))

  const fields: ContactField[] = [
    ...businessName,
    ...emails,
    ...phones,
    ...websites,
    ...socialLinks,
  ]
  const groups = {
    businessName: group(businessName),
    emails: group(emails),
    phones: group(phones),
    websites: group(websites),
    socialLinks: group(socialLinks),
  }

  return {
    status: fields.length > 0 ? 'extracted' : 'no-contact-data',
    classification: classification.value,
    classificationConfidence: classification.confidence,
    classificationEvidence: classification.evidence,
    ...groups,
    unavailableReason: fields.length > 0 ? null : 'No supported contact details were visible on this page.',
  }
}
