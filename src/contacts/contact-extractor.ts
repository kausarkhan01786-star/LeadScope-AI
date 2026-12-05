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

function findEmails(text: string): string[] {
  const matches = text.match(emailPattern) ?? []
  emailPattern.lastIndex = 0
  return matches.map((value) => value.trim()).filter((value) => normalizeEmail(value) !== null)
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
  text: string,
  headings: ContactPageSnapshot['headings'],
  pageType: PageType,
): Classification {
  const evidenceText = `${text} ${headings.map((heading) => heading.text).join(' ')}`
  const businessEvidence = pageType === 'business-page'
    ? 'approved business-page type'
    : /\b(business|company|studio|agency|llc|ltd|inc\.?|incorporated|corporation|sales team|customer support|office)\b/i
      .exec(evidenceText)?.[0] ?? null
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

function emailValues(snapshot: ContactPageSnapshot, sourceUrl: string, extractedAt: string, classification: ContactClassification) {
  const candidates = [
    ...findEmails(snapshot.visibleText).map((value) => ({
      value,
      extractionMethod: 'visible-page-text',
      confidence: 0.9,
    })),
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

      return findEmails(decodedValue).map((value) => ({
        value,
        extractionMethod: 'visible-mailto-anchor',
        confidence: 0.96,
      }))
    }),
  ]

  return deduplicateEmails(candidates)
    .map(({ value, extractionMethod, confidence }) => makeField<'email'>({
      type: 'email',
      value,
      normalizedValue: value.trim().toLowerCase(),
      sourceUrl,
      extractionMethod,
      confidence,
      extractedAt,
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
    })
  }

  return deduplicatePhones(candidates)
    .map(({ value, normalizedValue, extractionMethod, confidence }) => makeField<'phone'>({
      type: 'phone',
      value,
      normalizedValue,
      sourceUrl,
      extractionMethod,
      confidence,
      extractedAt,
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
    `${snapshot.pageTitle ?? ''} ${snapshot.visibleText}`,
    snapshot.headings,
    pageType,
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
  const websites = deduplicateUrls(websiteCandidates.map(({ url }) => ({
    normalizedValue: url.value,
  }))).map(({ normalizedValue }) => makeField<'website'>({
      type: 'website',
      value: normalizedValue,
      normalizedValue,
      sourceUrl,
      extractionMethod: 'visible-official-website-anchor',
      confidence: 0.9,
      extractedAt,
    }, classification.value))

  const socialCandidates = snapshot.links.flatMap((link) => {
    const url = normalizedUrl(link.href, sourceUrl)
    const platform = url ? identifySocialPlatform(url.hostname) : null
    return url && platform
      ? [{ url, platform, normalizedValue: url.value }]
      : []
  })
  const socialLinks = deduplicateUrls(socialCandidates)
    .map(({ url, platform }) => makeField<'social-link'>({
      type: 'social-link',
      value: url.value,
      normalizedValue: url.value,
      sourceUrl,
      extractionMethod: 'visible-social-anchor',
      confidence: 0.96,
      extractedAt,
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
