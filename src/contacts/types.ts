import type { PageType } from '../scanner/types'
import type {
  EvidenceReference,
  EvidenceSourceType,
} from '../shared/evidence'

export type ContactClassification = 'business' | 'individual' | 'unknown'

export type ContactFieldType =
  | 'business-name'
  | 'email'
  | 'phone'
  | 'website'
  | 'social-link'

export type SocialPlatform =
  | 'linkedin'
  | 'facebook'
  | 'instagram'
  | 'x'
  | 'youtube'

export type ContactExtractionStatus =
  | 'extracted'
  | 'no-contact-data'
  | 'not-authorized'
  | 'invalid-source'

export interface ContactField<Type extends ContactFieldType = ContactFieldType> {
  type: Type
  value: string
  normalizedValue: string | null
  sourceUrl: string
  extractionMethod: string
  visibility: 'public-visible' | 'public-structured'
  confidence: number
  extractedAt: string
  classification: ContactClassification
  sourceType: EvidenceSourceType
  sourceLocation: string
  evidenceReference: string
  evidence: readonly EvidenceReference[]
  socialPlatform?: SocialPlatform
}

export interface ContactFieldGroup<Type extends ContactFieldType> {
  status: 'available' | 'not-available'
  fields: readonly ContactField<Type>[]
}

export interface ContactExtractionResult {
  status: ContactExtractionStatus
  classification: ContactClassification
  classificationConfidence: number
  classificationEvidence: string | null
  businessName: ContactFieldGroup<'business-name'>
  emails: ContactFieldGroup<'email'>
  phones: ContactFieldGroup<'phone'>
  websites: ContactFieldGroup<'website'>
  socialLinks: ContactFieldGroup<'social-link'>
  unavailableReason: string | null
}

export interface ContactPageSnapshot {
  pageTitle: string | null
  sourceUrl: string
  domain: string
  expectedOriginMatches: boolean
  pageType: PageType
  visibleText: string
  headings: readonly {
    level: 1 | 2
    text: string
  }[]
  links: readonly {
    href: string
    text: string
  }[]
  businessContextEvidence?: string | null
}
