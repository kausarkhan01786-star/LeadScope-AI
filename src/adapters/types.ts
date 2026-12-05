import type { ExtractedField, PageType, WebsitePolicy } from '../scanner/types'

export type AdapterCapability =
  | 'page-metadata'
  | 'visible-listing-fields'
  | 'public-business-contacts'
  | 'social-links'

export interface AdapterContext {
  pageTitle: string | null
  sourceUrl: string
  domain: string
  pageType: PageType
}

export interface AdapterOutput {
  extractedFields: readonly ExtractedField[]
}

export interface WebsiteAdapter {
  id: string
  version: string
  supportedDomains: readonly string[]
  supportedPageTypes: readonly PageType[]
  capabilities: readonly AdapterCapability[]
  scan(context: AdapterContext): Promise<AdapterOutput>
}

export interface AdapterRegistry {
  select(policy: WebsitePolicy, context: AdapterContext): WebsiteAdapter | null
}
