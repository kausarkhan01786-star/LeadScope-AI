import type {
  ExtractedField,
  PageType,
  WebsitePolicyDecision,
} from '../scanner/types'
import type {
  PageDiscoveryResult,
  PageDiscoverySnapshot,
} from '../discovery/types'

export type AdapterCapability =
  | 'page-eligibility'
  | 'page-metadata'
  | 'visible-page-information'
  | 'structured-data-discovery'
  | 'visible-listing-fields'
  | 'public-business-contacts'
  | 'social-links'

export interface AdapterContext {
  pageTitle: string | null
  sourceUrl: string
  domain: string
  origin: string
  pageType: PageType
  discoveredAt: string
  requestedCapabilities: readonly AdapterCapability[]
  observation?: PageDiscoverySnapshot
}

export interface AdapterOutput {
  extractedFields: readonly ExtractedField[]
  discovery: PageDiscoveryResult
}

export interface WebsiteAdapter {
  id: string
  version: string
  originScope: 'registered-domains' | 'current-origin'
  supportedDomains: readonly string[]
  supportedPageTypes: readonly PageType[]
  capabilities: readonly AdapterCapability[]
  scan(context: AdapterContext): Promise<AdapterOutput>
}

export interface AdapterRegistry {
  select(policy: WebsitePolicyDecision, context: AdapterContext): WebsiteAdapter | null
}
