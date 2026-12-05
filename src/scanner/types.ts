import type { AdapterCapability } from '../adapters/types'
import type { ContactExtractionResult } from '../contacts/types'

export const pageTypes = [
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

export type PlatformSupportStatus =
  | 'Supported'
  | 'Requires Authorization'
  | 'Restricted'
  | 'Unsupported'

export type ScanStatus =
  | 'completed'
  | 'requires-authorization'
  | 'restricted'
  | 'unsupported'
  | 'permission-required'
  | 'failed'

export interface WebsitePolicy {
  id: string
  name: string
  domains: readonly string[]
  hostMatch: 'exact' | 'domain-and-subdomains'
  supportStatus: PlatformSupportStatus
  supportedPageTypes: readonly PageType[]
  adapterIds: readonly string[]
  allowedCapabilities: readonly AdapterCapability[]
  policyNote: string
}

export interface ExtractedField {
  name: string
  value: string
  sourceUrl: string
  visibility: 'public-visible'
  extractionMethod: string
  adapterId: string
}

export interface ScanProvenance {
  initiatedBy: 'user'
  accessMethod: 'activeTab'
  policyId: string
  supportStatus: PlatformSupportStatus
  adapterId: string | null
  adapterVersion: string | null
  pageTypeSource: 'approved-test-meta' | null
  scannedAt: string
}

export interface ScanResult {
  pageTitle: string | null
  sourceUrl: string | null
  domain: string | null
  pageType: PageType | null
  scanStatus: ScanStatus
  extractedFields: readonly ExtractedField[]
  contacts: ContactExtractionResult
  provenance: ScanProvenance
  message: string
}

export interface ReadPageMetadataResult {
  pageTitle: string | null
  sourceUrl: string
  domain: string
  pageTypeMarker: string | null
  expectedHostMatches: boolean
}
