import type {
  ExtractedField,
  PageType,
  WebsitePolicyDecision,
  VisiblePageInformationResult,
} from '../scanner/types'

export type AdapterCapability =
  | 'page-eligibility'
  | 'page-metadata'
  | 'visible-page-information'
  | 'visible-listing-fields'
  | 'public-business-contacts'
  | 'social-links'

export interface AdapterContext {
  pageTitle: string | null
  sourceUrl: string
  domain: string
  origin: string
  pageType: PageType
  requestedCapabilities: readonly AdapterCapability[]
  observation?: VisiblePageInformationResult
}

export interface AdapterOutput {
  extractedFields: readonly ExtractedField[]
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
