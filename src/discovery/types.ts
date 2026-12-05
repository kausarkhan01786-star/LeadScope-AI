import type {
  ContactExtractionResult,
  ContactPageSnapshot,
} from '../contacts/types'
import type { LeadRecord } from '../leads/types'
import type { EvidenceProvenance } from '../shared/evidence'

export type MetadataFieldType =
  | 'page-title'
  | 'meta-description'
  | 'canonical-url'
  | 'og-title'
  | 'og-description'
  | 'og-url'
  | 'og-site-name'
  | 'twitter-title'
  | 'twitter-description'
  | 'twitter-url'
  | 'twitter-site'
  | 'application-name'

export type StructuredFieldType =
  | 'business-type'
  | 'business-name'
  | 'address'
  | 'email'
  | 'phone'
  | 'website'
  | 'social-link'

export interface MetadataObservation {
  type: MetadataFieldType
  value: string
  sourceType: 'document-title' | 'meta-tag' | 'canonical-link'
  sourceLocation: string
}

export interface StructuredDataObservation {
  type: StructuredFieldType
  value: string
  entityType: string
  sourceType: 'json-ld' | 'microdata' | 'rdfa'
  sourceLocation: string
  evidenceReference: string
}

export interface ListingCardObservation {
  title: string
  text: string
  sourceLocation: string
  evidenceReference: string
  links: readonly {
    href: string
    text: string
  }[]
}

export type StructuredDataStatus = 'available' | 'none' | 'malformed' | 'partial'

export interface PageDiscoverySnapshot extends ContactPageSnapshot {
  pageContext: 'public-candidate' | 'private-or-authenticated' | 'origin-mismatch' | 'unsupported-page-type' | 'unreadable'
  pageTypeMarker: string | null
  reason: string | null
  metadata: readonly MetadataObservation[]
  structuredObservations: readonly StructuredDataObservation[]
  listingCards: readonly ListingCardObservation[]
  structuredDataStatus: StructuredDataStatus
  businessContextEvidence: string | null
}

export interface DiscoveryField extends EvidenceProvenance {
  type: MetadataFieldType | 'business-type' | 'address'
  value: string
  normalizedValue: string | null
  sourceUrl: string
  discoveredAt: string
}

export type PageDiscoveryStatus =
  | 'discovered'
  | 'partial'
  | 'no-information'
  | 'unsupported'

export interface PageDiscoveryResult {
  status: PageDiscoveryStatus
  metadata: readonly DiscoveryField[]
  structuredBusinessFields: readonly DiscoveryField[]
  contacts: ContactExtractionResult
  leads: readonly LeadRecord[]
  structuredDataStatus: StructuredDataStatus
  sourceUrl: string
  discoveredAt: string
  unavailableReason: string | null
}
