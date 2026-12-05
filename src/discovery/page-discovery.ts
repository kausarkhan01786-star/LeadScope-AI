import {
  extractContactsFromPage,
  identifySocialPlatform,
  normalizeContactUrl,
  normalizeEmail,
  normalizePhoneNumber,
} from '../contacts/contact-extractor'
import type {
  ContactClassification,
  ContactExtractionResult,
  ContactField,
  ContactFieldGroup,
  ContactFieldType,
  SocialPlatform,
} from '../contacts/types'
import type {
  EvidenceReference,
  EvidenceSourceType,
} from '../shared/evidence'
import type {
  DiscoveryField,
  MetadataObservation,
  PageDiscoveryResult,
  PageDiscoverySnapshot,
  StructuredDataObservation,
} from './types'
import { discoverLeads } from '../leads/lead-discovery'

function normalizedText(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

function evidenceFor(
  sourceType: EvidenceSourceType,
  sourceLocation: string,
  reference: string,
  evidence: string,
): EvidenceReference {
  return { sourceType, sourceLocation, reference, evidence }
}

function canonicalMetadataValue(
  observation: MetadataObservation,
  sourceUrl: string,
): { value: string; normalizedValue: string | null } | null {
  const value = normalizedText(observation.value)
  if (!value) {
    return null
  }
  if (observation.type.endsWith('-url') || observation.type === 'canonical-url') {
    const normalizedValue = normalizeContactUrl(value, sourceUrl)
    return normalizedValue ? { value, normalizedValue } : null
  }
  return { value, normalizedValue: value.toLowerCase() }
}

function metadataConfidence(observation: MetadataObservation): number {
  switch (observation.sourceType) {
    case 'document-title':
      return 0.78
    case 'canonical-link':
      return 0.9
    case 'meta-tag':
      return observation.type.endsWith('-url') ? 0.82 : 0.76
  }
}

function mergeDiscoveryFields(fields: readonly DiscoveryField[]): DiscoveryField[] {
  const merged = new Map<string, DiscoveryField>()
  for (const field of fields) {
    const key = `${field.type}:${field.normalizedValue ?? field.value.toLowerCase()}`
    const previous = merged.get(key)
    if (!previous) {
      merged.set(key, field)
      continue
    }

    const evidence = [...previous.evidence]
    for (const reference of field.evidence) {
      if (!evidence.some((item) =>
        item.sourceType === reference.sourceType
        && item.sourceLocation === reference.sourceLocation
        && item.reference === reference.reference
        && item.evidence === reference.evidence)) {
        evidence.push(reference)
      }
    }
    merged.set(key, {
      ...previous,
      evidence,
      confidence: Math.min(0.94, Math.max(previous.confidence, field.confidence)),
    })
  }
  return [...merged.values()]
}

function metadataFields(
  observations: readonly MetadataObservation[],
  sourceUrl: string,
  discoveredAt: string,
): DiscoveryField[] {
  const fields = observations.flatMap((observation, index) => {
    const normalized = canonicalMetadataValue(observation, sourceUrl)
    if (!normalized) {
      return []
    }
    const reference = `metadata:${observation.sourceLocation}:${index}`
    return [{
      type: observation.type,
      ...normalized,
      sourceUrl,
      sourceType: observation.sourceType,
      sourceLocation: observation.sourceLocation,
      evidenceReference: reference,
      evidence: [evidenceFor(
        observation.sourceType,
        observation.sourceLocation,
        reference,
        observation.value,
      )],
      confidence: metadataConfidence(observation),
      discoveredAt,
    }]
  })
  return mergeDiscoveryFields(fields)
}

function structuredConfidence(sourceType: StructuredDataObservation['sourceType']): number {
  switch (sourceType) {
    case 'json-ld':
      return 0.8
    case 'microdata':
    case 'rdfa':
      return 0.76
  }
}

function validStructuredValue(
  observation: StructuredDataObservation,
  sourceUrl: string,
): { value: string; normalizedValue: string | null; socialPlatform?: SocialPlatform } | null {
  const value = normalizedText(observation.value)
  if (!value) {
    return null
  }

  switch (observation.type) {
    case 'business-type':
      return value.length <= 100
        ? { value, normalizedValue: value.toLowerCase() }
        : null
    case 'business-name':
      return value.length > 1 && value.length <= 160
        ? { value, normalizedValue: value.toLowerCase() }
        : null
    case 'address':
      return value.length <= 500
        ? { value, normalizedValue: value.toLowerCase() }
        : null
    case 'email': {
      const normalizedValue = normalizeEmail(value)
      return normalizedValue ? { value, normalizedValue } : null
    }
    case 'phone': {
      const normalizedValue = normalizePhoneNumber(value)
      return normalizedValue ? { value, normalizedValue } : null
    }
    case 'website': {
      const normalizedValue = normalizeContactUrl(value, sourceUrl)
      if (!normalizedValue) {
        return null
      }
      const currentPage = normalizeContactUrl(sourceUrl, sourceUrl)
      if (normalizedValue === currentPage) {
        return null
      }
      return { value: normalizedValue, normalizedValue }
    }
    case 'social-link': {
      const normalizedValue = normalizeContactUrl(value, sourceUrl)
      if (!normalizedValue) {
        return null
      }
      try {
        const socialPlatform = identifySocialPlatform(
          new URL(normalizedValue).hostname,
        )
        return socialPlatform
          ? { value: normalizedValue, normalizedValue, socialPlatform }
          : null
      } catch {
        return null
      }
    }
  }
}

function toDiscoveryField(
  observation: StructuredDataObservation,
  sourceUrl: string,
  discoveredAt: string,
): DiscoveryField | null {
  if (observation.type !== 'business-type' && observation.type !== 'address') {
    return null
  }
  const normalized = validStructuredValue(observation, sourceUrl)
  if (!normalized) {
    return null
  }
  const reference = `${observation.sourceType}:${observation.evidenceReference}`
  return {
    type: observation.type,
    ...normalized,
    sourceUrl,
    sourceType: observation.sourceType,
    sourceLocation: observation.sourceLocation,
    evidenceReference: reference,
    evidence: [evidenceFor(
      observation.sourceType,
      observation.sourceLocation,
      reference,
      observation.value,
    )],
    confidence: structuredConfidence(observation.sourceType),
    discoveredAt,
  }
}

function structuredContactField<Type extends ContactFieldType>(
  observation: StructuredDataObservation,
  type: Type,
  sourceUrl: string,
  extractedAt: string,
  classification: ContactClassification,
): ContactField<Type> | null {
  if (observation.type !== type) {
    return null
  }
  const normalized = validStructuredValue(observation, sourceUrl)
  if (!normalized) {
    return null
  }
  const reference = `${observation.sourceType}:${observation.evidenceReference}`
  return {
    type,
    value: normalized.value,
    normalizedValue: normalized.normalizedValue,
    sourceUrl,
    extractionMethod: `structured-${observation.sourceType}`,
    visibility: 'public-structured',
    confidence: structuredConfidence(observation.sourceType),
    extractedAt,
    classification,
    sourceType: observation.sourceType,
    sourceLocation: observation.sourceLocation,
    evidenceReference: reference,
    evidence: [evidenceFor(
      observation.sourceType,
      observation.sourceLocation,
      reference,
      observation.value,
    )],
    ...(normalized.socialPlatform
      ? { socialPlatform: normalized.socialPlatform }
      : {}),
  }
}

function deduplicateContactFields<Type extends ContactFieldType>(
  fields: readonly ContactField<Type>[],
): ContactField<Type>[] {
  const merged = new Map<string, ContactField<Type>>()
  for (const field of fields) {
    const key = field.normalizedValue?.toLowerCase()
      ?? normalizedText(field.value).toLowerCase()
    const previous = merged.get(key)
    if (!previous) {
      merged.set(key, field)
      continue
    }

    const evidence = [...previous.evidence]
    for (const reference of field.evidence) {
      if (!evidence.some((item) =>
        item.sourceType === reference.sourceType
        && item.sourceLocation === reference.sourceLocation
        && item.reference === reference.reference
        && item.evidence === reference.evidence)) {
        evidence.push(reference)
      }
    }
    merged.set(key, {
      ...previous,
      evidence,
      confidence: Math.min(0.97, Math.max(previous.confidence, field.confidence)),
    })
  }
  return [...merged.values()]
}

function mergeGroup<Type extends ContactFieldType>(
  visible: ContactFieldGroup<Type>,
  structured: readonly ContactField<Type>[],
): ContactFieldGroup<Type> {
  const fields = deduplicateContactFields([...visible.fields, ...structured])
  return {
    status: fields.length > 0 ? 'available' : 'not-available',
    fields,
  }
}

function makeNoContactResult(
  classification: ContactClassification,
  classificationConfidence: number,
  classificationEvidence: string | null,
  reason: string,
): ContactExtractionResult {
  const emptyGroup = <Type extends ContactFieldType>(): ContactFieldGroup<Type> => ({
    status: 'not-available',
    fields: [],
  })
  return {
    status: 'no-contact-data',
    classification,
    classificationConfidence,
    classificationEvidence,
    businessName: emptyGroup<'business-name'>(),
    emails: emptyGroup<'email'>(),
    phones: emptyGroup<'phone'>(),
    websites: emptyGroup<'website'>(),
    socialLinks: emptyGroup<'social-link'>(),
    unavailableReason: reason,
  }
}

function structuredContactFields<Type extends ContactFieldType>(
  observations: readonly StructuredDataObservation[],
  snapshot: PageDiscoverySnapshot,
  sourceUrl: string,
  extractedAt: string,
  type: Type,
): ContactField<Type>[] {
  return observations.flatMap((observation) => {
    if (observation.entityType.toLowerCase() === 'person') {
      const visibleSegments = [
        snapshot.visibleText,
        ...snapshot.links.flatMap((link) => [link.text, link.href]),
      ]
      if (type === 'email') {
        const normalizedEmail = normalizeEmail(observation.value)
        if (!normalizedEmail || !visibleSegments.some((segment) =>
          segment.toLowerCase().includes(normalizedEmail))) {
          return []
        }
      } else if (type === 'phone') {
        const normalizedPhone = normalizePhoneNumber(observation.value)
        const normalizedDigits = normalizedPhone?.replace(/\D/g, '') ?? ''
        if (!normalizedPhone || !visibleSegments.some((segment) =>
          segment.replace(/\D/g, '').includes(normalizedDigits))) {
          return []
        }
      } else {
        return []
      }
    }
    const field = structuredContactField<Type>(
      observation,
      type,
      sourceUrl,
      extractedAt,
      'business',
    )
    return field ? [field] : []
  })
}

function emptyContactGroups(): Pick<
  ContactExtractionResult,
  'businessName' | 'emails' | 'phones' | 'websites' | 'socialLinks'
> {
  return {
    businessName: { status: 'not-available', fields: [] },
    emails: { status: 'not-available', fields: [] },
    phones: { status: 'not-available', fields: [] },
    websites: { status: 'not-available', fields: [] },
    socialLinks: { status: 'not-available', fields: [] },
  }
}

function contactResult(
  snapshot: PageDiscoverySnapshot,
  sourceUrl: string,
  discoveredAt: string,
): ContactExtractionResult {
  const visible = extractContactsFromPage(
    snapshot,
    'general-page',
    discoveredAt,
  )
  const visibleIsBusiness = visible.classification === 'business'
  const hasStructuredBusiness = snapshot.structuredObservations.some(
    (observation) => observation.type === 'business-type',
  )
  const classification: ContactClassification = hasStructuredBusiness
    ? 'business'
    : visible.classification
  const classificationConfidence = hasStructuredBusiness
    ? Math.max(visibleIsBusiness ? visible.classificationConfidence : 0, 0.78)
    : visible.classificationConfidence
  const classificationEvidence = hasStructuredBusiness
    ? snapshot.businessContextEvidence
    : visible.classificationEvidence
  const visibleGroups = visibleIsBusiness
    ? {
      businessName: visible.businessName,
      emails: visible.emails,
      phones: visible.phones,
      websites: visible.websites,
      socialLinks: visible.socialLinks,
    }
    : emptyContactGroups()
  const structured = {
    businessName: structuredContactFields<'business-name'>(
      snapshot.structuredObservations,
      snapshot,
      sourceUrl,
      discoveredAt,
      'business-name',
    ),
    emails: structuredContactFields<'email'>(
      snapshot.structuredObservations,
      snapshot,
      sourceUrl,
      discoveredAt,
      'email',
    ),
    phones: structuredContactFields<'phone'>(
      snapshot.structuredObservations,
      snapshot,
      sourceUrl,
      discoveredAt,
      'phone',
    ),
    websites: structuredContactFields<'website'>(
      snapshot.structuredObservations,
      snapshot,
      sourceUrl,
      discoveredAt,
      'website',
    ),
    socialLinks: structuredContactFields<'social-link'>(
      snapshot.structuredObservations,
      snapshot,
      sourceUrl,
      discoveredAt,
      'social-link',
    ),
  }
  const groups = {
    businessName: mergeGroup(visibleGroups.businessName, structured.businessName),
    emails: mergeGroup(visibleGroups.emails, structured.emails),
    phones: mergeGroup(visibleGroups.phones, structured.phones),
    websites: mergeGroup(visibleGroups.websites, structured.websites),
    socialLinks: mergeGroup(visibleGroups.socialLinks, structured.socialLinks),
  }
  const fieldCount = Object.values(groups).reduce(
    (count, group) => count + group.fields.length,
    0,
  )
  if (fieldCount === 0) {
    return makeNoContactResult(
      classification,
      classificationConfidence,
      classificationEvidence,
      visible.classification === 'business'
        ? 'No supported public business contact details were found.'
        : 'No contact data was returned because a public business context could not be established.',
    )
  }
  return {
    status: 'extracted',
    classification,
    classificationConfidence,
    classificationEvidence,
    ...groups,
    unavailableReason: null,
  }
}

export function discoverPage(
  snapshot: PageDiscoverySnapshot,
  discoveredAt: string,
): PageDiscoveryResult {
  const isEligible = snapshot.pageContext === 'public-candidate'
    && snapshot.expectedOriginMatches
    && snapshot.pageType === 'general-page'
    && (!snapshot.pageTypeMarker || snapshot.pageTypeMarker === 'general-page')
  if (!isEligible) {
    return {
      status: 'unsupported',
      metadata: [],
      structuredBusinessFields: [],
      leads: [],
      contacts: makeNoContactResult(
        'unknown',
        0,
        null,
        snapshot.reason ?? 'Page discovery is unavailable for this context.',
      ),
      structuredDataStatus: snapshot.structuredDataStatus,
      sourceUrl: snapshot.sourceUrl,
      discoveredAt,
      unavailableReason: snapshot.reason ?? 'Page discovery is unavailable for this context.',
    }
  }

  const sourceUrl = normalizeContactUrl(snapshot.sourceUrl, snapshot.sourceUrl)
    ?? snapshot.sourceUrl
  const metadata = metadataFields(snapshot.metadata, sourceUrl, discoveredAt)
  const structuredBusinessFields = mergeDiscoveryFields(
    snapshot.structuredObservations.flatMap((observation) => {
      const field = toDiscoveryField(observation, sourceUrl, discoveredAt)
      return field ? [field] : []
    }),
  )
  const contacts = contactResult(snapshot, sourceUrl, discoveredAt)
  const leads = discoverLeads(snapshot, discoveredAt)
  const hasInformation = metadata.length > 0
    || structuredBusinessFields.length > 0
    || leads.length > 0
    || contacts.status === 'extracted'
  const status = !hasInformation
    ? snapshot.structuredDataStatus === 'malformed' || snapshot.structuredDataStatus === 'partial'
      ? 'partial'
      : 'no-information'
    : snapshot.structuredDataStatus === 'malformed' || snapshot.structuredDataStatus === 'partial'
      ? 'partial'
      : 'discovered'
  return {
    status,
    metadata,
    structuredBusinessFields,
    contacts,
    leads,
    structuredDataStatus: snapshot.structuredDataStatus,
    sourceUrl,
    discoveredAt,
    unavailableReason: hasInformation
      ? null
      : snapshot.structuredDataStatus === 'malformed'
        ? 'No supported public information was found; some structured data could not be parsed.'
        : 'No eligible lead cards, metadata, structured business information, or public business contacts were found.',
  }
}
