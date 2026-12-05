import type { WebsitePolicy } from './types'

export const websitePolicies: readonly WebsitePolicy[] = [
  {
    id: 'approved-test-pages',
    name: 'LeadScope approved test pages',
    domains: ['demo.leadscope.test'],
    hostMatch: 'exact',
    supportStatus: 'Supported',
    supportedPageTypes: ['business-page', 'contact-page'],
    adapterIds: ['approved-test-generic'],
    allowedCapabilities: ['page-metadata'],
    policyNote: 'Reserved test domain; metadata-only adapter for local fixtures.',
  },
  {
    id: 'restricted-test-pages',
    name: 'Restricted test platform',
    domains: ['restricted.leadscope.test'],
    hostMatch: 'exact',
    supportStatus: 'Restricted',
    supportedPageTypes: [],
    adapterIds: [],
    allowedCapabilities: [],
    policyNote: 'Test policy entry used to verify fail-closed behavior.',
  },
  {
    id: 'fiverr-policy-pending',
    name: 'Fiverr',
    domains: ['fiverr.com'],
    hostMatch: 'domain-and-subdomains',
    supportStatus: 'Requires Authorization',
    supportedPageTypes: [],
    adapterIds: [],
    allowedCapabilities: [],
    policyNote: 'No platform access approval is recorded; scanning is blocked.',
  },
  {
    id: 'upwork-policy-pending',
    name: 'Upwork',
    domains: ['upwork.com'],
    hostMatch: 'domain-and-subdomains',
    supportStatus: 'Requires Authorization',
    supportedPageTypes: [],
    adapterIds: [],
    allowedCapabilities: [],
    policyNote: 'No platform access approval is recorded; scanning is blocked.',
  },
  {
    id: 'freelancer-policy-pending',
    name: 'Freelancer.com',
    domains: ['freelancer.com'],
    hostMatch: 'domain-and-subdomains',
    supportStatus: 'Requires Authorization',
    supportedPageTypes: [],
    adapterIds: [],
    allowedCapabilities: [],
    policyNote: 'No platform access approval is recorded; scanning is blocked.',
  },
  {
    id: '99designs-policy-pending',
    name: '99designs',
    domains: ['99designs.com'],
    hostMatch: 'domain-and-subdomains',
    supportStatus: 'Requires Authorization',
    supportedPageTypes: [],
    adapterIds: [],
    allowedCapabilities: [],
    policyNote: 'No platform access approval is recorded; scanning is blocked.',
  },
]

export const unsupportedWebsitePolicy: WebsitePolicy = {
  id: 'unsupported-domain',
  name: 'Unsupported domain',
  domains: [],
  hostMatch: 'exact',
  supportStatus: 'Unsupported',
  supportedPageTypes: [],
  adapterIds: [],
  allowedCapabilities: [],
  policyNote: 'This domain is not explicitly approved for scanning.',
}

export function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/\.$/, '')
}

function policyMatchesHostname(policy: WebsitePolicy, hostname: string): boolean {
  return policy.domains.some((domain) => {
    const normalizedDomain = normalizeHostname(domain)
    return hostname === normalizedDomain
      || (policy.hostMatch === 'domain-and-subdomains'
        && hostname.endsWith(`.${normalizedDomain}`))
  })
}

export function getWebsitePolicy(hostname: string): WebsitePolicy {
  const normalizedHostname = normalizeHostname(hostname)
  const matchingPolicies = websitePolicies
    .filter((policy) => policyMatchesHostname(policy, normalizedHostname))
    .sort((left, right) => {
      const leftLength = Math.max(...left.domains.map((domain) => domain.length))
      const rightLength = Math.max(...right.domains.map((domain) => domain.length))
      return rightLength - leftLength
    })

  return matchingPolicies[0] ?? unsupportedWebsitePolicy
}
