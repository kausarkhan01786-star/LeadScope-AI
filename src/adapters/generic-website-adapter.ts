import type {
  AdapterContext,
  AdapterRegistry,
  WebsiteAdapter,
} from './types'
import type { WebsitePolicyDecision } from '../scanner/types'
import { discoverPage } from '../discovery/page-discovery'

function urlMatchesOrigin(
  sourceUrl: string,
  origin: string,
  domain: string,
): boolean {
  try {
    const url = new URL(sourceUrl)
    return (
      url.origin === origin &&
      url.hostname.toLowerCase().replace(/\.$/, '') ===
        domain.toLowerCase().replace(/\.$/, '')
    )
  } catch {
    return false
  }
}

function sameOriginPath(left: string, right: string): boolean {
  try {
    const leftUrl = new URL(left)
    const rightUrl = new URL(right)
    return leftUrl.origin === rightUrl.origin && leftUrl.pathname === rightUrl.pathname
  } catch {
    return false
  }
}

export class StaticAdapterRegistry implements AdapterRegistry {
  private readonly adaptersById: ReadonlyMap<string, WebsiteAdapter>

  constructor(adapters: readonly WebsiteAdapter[]) {
    const entries = adapters.map((registeredAdapter) => [
      registeredAdapter.id,
      registeredAdapter,
    ] as const)

    if (new Set(entries.map(([id]) => id)).size !== entries.length) {
      throw new Error('Adapter IDs must be unique.')
    }

    this.adaptersById = new Map(entries)
  }

  select(
    policy: WebsitePolicyDecision,
    context: AdapterContext,
  ): WebsiteAdapter | null {
    if (policy.status === 'blocked' || policy.status === 'review-required') {
      return null
    }

    for (const adapterId of policy.adapterIds) {
      const candidate = this.adaptersById.get(adapterId)
      if (!candidate) {
        continue
      }

      const requestedCapabilitiesAreSupported =
        context.requestedCapabilities.length > 0 &&
        context.requestedCapabilities.every(
          (capability) =>
            candidate.capabilities.includes(capability) &&
            policy.capabilities.includes(capability),
        )
      const sourceOriginMatches = urlMatchesOrigin(
        context.sourceUrl,
        context.origin,
        context.domain,
      )
      const isApprovedOrigin =
        sourceOriginMatches &&
        policy.origin === context.origin &&
        (candidate.originScope === 'current-origin'
          ? policy.category === 'general'
          : candidate.supportedDomains.some(
              (domain) => domain.toLowerCase() === context.domain.toLowerCase(),
            ))
      const isSupportedPageType = candidate.supportedPageTypes.includes(
        context.pageType,
      )

      if (
        requestedCapabilitiesAreSupported &&
        isApprovedOrigin &&
        isSupportedPageType
      ) {
        return candidate
      }
    }

    return null
  }
}

const genericWebsiteAdapter: WebsiteAdapter = {
  id: 'generic-website',
  version: '0.1.0',
  originScope: 'current-origin',
  supportedDomains: [],
  supportedPageTypes: ['general-page'],
  capabilities: [
    'page-eligibility',
    'page-metadata',
    'visible-page-information',
    'visible-listing-fields',
    'structured-data-discovery',
    'public-business-contacts',
    'social-links',
  ],
  async scan(context) {
    const observation = context.observation
    if (!observation || observation.pageContext !== 'public-candidate') {
      throw new Error('The generic adapter requires an approved page discovery snapshot.')
    }

    const discovery = discoverPage(observation, context.discoveredAt)
    return {
      discovery,
      extractedFields: discovery.metadata.map((field) => ({
        name: field.type,
        value: field.value,
        normalizedValue: field.normalizedValue,
        sourceUrl: field.sourceUrl,
        visibility: 'public-metadata',
        extractionMethod: field.sourceType,
        adapterId: 'generic-website',
        sourceType: field.sourceType,
        sourceLocation: field.sourceLocation,
        evidenceReference: field.evidenceReference,
        evidence: field.evidence,
        confidence: field.confidence,
        discoveredAt: field.discoveredAt,
      })),
    }
  },
}

export const adapterRegistry = new StaticAdapterRegistry([
  genericWebsiteAdapter,
])

export async function runAdapter(
  selectedAdapter: WebsiteAdapter,
  context: AdapterContext,
  policy: WebsitePolicyDecision,
): Promise<Awaited<ReturnType<WebsiteAdapter['scan']>>> {
  const originSupported =
    urlMatchesOrigin(context.sourceUrl, context.origin, context.domain) &&
    policy.origin === context.origin &&
    (selectedAdapter.originScope === 'current-origin'
      ? policy.category === 'general'
      : selectedAdapter.supportedDomains.some(
          (domain) => domain.toLowerCase() === context.domain.toLowerCase(),
        ))
  const capabilitiesAreApproved = context.requestedCapabilities.every(
    (capability) =>
      selectedAdapter.capabilities.includes(capability) &&
      policy.capabilities.includes(capability),
  )

  if (
    (policy.status !== 'supported' && policy.status !== 'limited') ||
    !policy.adapterIds.includes(selectedAdapter.id) ||
    !originSupported ||
    context.requestedCapabilities.length === 0 ||
    !capabilitiesAreApproved ||
    !selectedAdapter.supportedPageTypes.includes(context.pageType) ||
    (context.observation !== undefined &&
      (!context.observation.expectedOriginMatches ||
        context.observation.pageContext !== 'public-candidate' ||
        (context.observation.pageTypeMarker !== null &&
          context.observation.pageTypeMarker !== 'general-page') ||
        !urlMatchesOrigin(
          context.observation.sourceUrl,
          context.origin,
          context.domain,
        ) ||
        !sameOriginPath(context.sourceUrl, context.observation.sourceUrl)))
  ) {
    throw new Error(
      'The selected adapter is not approved for this origin, page type, or capability.',
    )
  }

  return selectedAdapter.scan(context)
}
