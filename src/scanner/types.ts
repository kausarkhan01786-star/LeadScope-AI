import type { AdapterCapability } from '../adapters/types'
import type { PageDiscoveryResult, PageDiscoverySnapshot } from '../discovery/types'
import type {
  EvidenceReference,
  EvidenceSourceType,
} from '../shared/evidence'

export const pageTypes = [
  'general-page',
  'business-page',
  'contact-page',
  'job-post',
  'project-listing',
  'buyer-request',
  'freelancer-profile',
  'business-profile',
  'directory-listing',
] as const

export type PageType = (typeof pageTypes)[number]

export type WebsiteCategory =
  | 'general'
  | 'marketplace'
  | 'restricted'
  | 'unknown'

export type PolicyStatus =
  | 'supported'
  | 'limited'
  | 'review-required'
  | 'blocked'

export type PageContextStatus =
  | 'public-candidate'
  | 'private-or-authenticated'
  | 'origin-mismatch'
  | 'unsupported-page-type'
  | 'unreadable'

export type ScanStatus =
  | 'completed'
  | 'review-required'
  | 'blocked'
  | 'permission-required'
  | 'failed'

export interface WebsitePolicyDecision {
  id: string
  name: string
  origin: string | null
  domain: string | null
  category: WebsiteCategory
  pageType: PageType | null
  capabilities: readonly AdapterCapability[]
  accessMethod: 'activeTab' | 'none'
  status: PolicyStatus
  reason: string
  restrictions: readonly string[]
  adapterIds: readonly string[]
}

export interface ExtractedField {
  name: string
  value: string
  normalizedValue: string | null
  sourceUrl: string
  visibility: 'public-visible' | 'public-metadata'
  extractionMethod: string
  adapterId: string
  sourceType: EvidenceSourceType
  sourceLocation: string
  evidenceReference: string
  evidence: readonly EvidenceReference[]
  confidence: number
  discoveredAt: string
}

export interface ScanProvenance {
  initiatedBy: 'user'
  accessMethod: 'activeTab' | 'none'
  policyId: string
  policyStatus: PolicyStatus
  adapterId: string | null
  adapterVersion: string | null
  pageTypeSource: 'generic-fallback' | 'page-marker' | null
  scannedAt: string
}

export interface ScanResult {
  pageTitle: string | null
  sourceUrl: string | null
  domain: string | null
  pageType: PageType | null
  scanStatus: ScanStatus
  policy: WebsitePolicyDecision
  supportedCapabilities: readonly AdapterCapability[]
  extractedFields: readonly ExtractedField[]
  discovery: PageDiscoveryResult | null
  provenance: ScanProvenance
  message: string
}

export interface PageEligibilityReadResult {
  sourceUrl: string
  domain: string
  expectedOriginMatches: boolean
  pageContext: PageContextStatus
  pageTypeMarker: string | null
  reason: string | null
}

export type PageDiscoveryReadResult = PageDiscoverySnapshot
