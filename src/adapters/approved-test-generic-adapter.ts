import type {
  AdapterContext,
  AdapterRegistry,
  WebsiteAdapter,
} from './types'
import type { WebsitePolicy } from '../scanner/types'
import { normalizeHostname } from '../scanner/website-policy-registry'

const adapter: WebsiteAdapter = {
  id: 'approved-test-generic',
  version: '0.1.0',
  supportedDomains: ['demo.leadscope.test'],
  supportedPageTypes: ['business-page', 'contact-page'],
  capabilities: ['page-metadata'],
  async scan() {
    return { extractedFields: [] }
  },
}

function hostIsSupported(adapterDomain: string, contextDomain: string): boolean {
  return normalizeHostname(adapterDomain) === normalizeHostname(contextDomain)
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

  select(policy: WebsitePolicy, context: AdapterContext): WebsiteAdapter | null {
    if (policy.supportStatus !== 'Supported') {
      return null
    }

    for (const adapterId of policy.adapterIds) {
      const candidate = this.adaptersById.get(adapterId)
      if (!candidate) {
        continue
      }

      const capabilitiesAreApproved = candidate.capabilities.every((capability) =>
        policy.allowedCapabilities.includes(capability),
      )
      const isApprovedDomain = candidate.supportedDomains.some((domain) =>
        hostIsSupported(domain, context.domain),
      )
      const isSupportedPageType = candidate.supportedPageTypes.includes(context.pageType)
        && policy.supportedPageTypes.includes(context.pageType)

      if (capabilitiesAreApproved && isApprovedDomain && isSupportedPageType) {
        return candidate
      }
    }

    return null
  }
}

export const approvedTestAdapter = adapter
export const adapterRegistry = new StaticAdapterRegistry([approvedTestAdapter])

export async function runAdapter(
  selectedAdapter: WebsiteAdapter,
  context: AdapterContext,
): Promise<Awaited<ReturnType<WebsiteAdapter['scan']>>> {
  const domainSupported = selectedAdapter.supportedDomains.some((domain) =>
    hostIsSupported(domain, context.domain),
  )
  if (!domainSupported || !selectedAdapter.supportedPageTypes.includes(context.pageType)) {
    throw new Error('The selected adapter does not support this domain and page type.')
  }

  return selectedAdapter.scan(context)
}
