import type { ReadPageMetadataResult } from '../scanner/types'

export function readPageMetadata(expectedHostname: string): ReadPageMetadataResult {
  const domain = location.hostname.toLowerCase().replace(/\.$/, '')
  const sourceUrl = location.href
  const expectedHostMatches = domain === expectedHostname.toLowerCase().replace(/\.$/, '')

  if (!expectedHostMatches) {
    return {
      pageTitle: null,
      sourceUrl,
      domain,
      pageTypeMarker: null,
      expectedHostMatches: false,
    }
  }

  const pageTypeMarker = document
    .querySelector<HTMLMetaElement>('meta[name="leadscope-page-type"]')
    ?.content.trim() || null

  return {
    pageTitle: document.title.trim() || null,
    sourceUrl,
    domain,
    pageTypeMarker,
    expectedHostMatches: true,
  }
}
