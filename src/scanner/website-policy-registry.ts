import type { AdapterCapability } from '../adapters/types'
import type {
  PageContextStatus,
  PageType,
  PolicyStatus,
  WebsiteCategory,
  WebsitePolicyDecision,
} from './types'

export interface WebsitePolicyRule {
  id: string
  name: string
  domains: readonly string[]
  hostMatch: 'exact' | 'domain-and-subdomains'
  category: WebsiteCategory
  status: Extract<PolicyStatus, 'review-required' | 'blocked'>
  reason: string
  restrictions: readonly string[]
}

export interface PolicyEvaluationRequest {
  url: string
  stage: 'eligibility' | 'observation'
  pageContext?: PageContextStatus
  pageTypeMarker?: string | null
}

const marketplaceDomains = [
  { name: 'Fiverr', domain: 'fiverr.com' },
  { name: 'Upwork', domain: 'upwork.com' },
  { name: 'Freelancer', domain: 'freelancer.com' },
  { name: 'Bikroy', domain: 'bikroy.com' },
  { name: '99designs', domain: '99designs.com' },
  { name: 'PeoplePerHour', domain: 'peopleperhour.com' },
] as const

export const websitePolicyRules: readonly WebsitePolicyRule[] = [
  {
    id: 'restricted-test-host',
    name: 'Restricted Test Host',
    domains: ['restricted.leadscope.test'],
    hostMatch: 'exact',
    category: 'restricted',
    status: 'blocked',
    reason: 'This host is explicitly restricted for scanner testing.',
    restrictions: ['No page reader is injected.'],
  },
  ...marketplaceDomains.map(({ name, domain }) => ({
    id: `marketplace-${domain.replace(/\./g, '-')}`,
    name,
    domains: [domain],
    hostMatch: 'domain-and-subdomains' as const,
    category: 'marketplace' as const,
    status: 'review-required' as const,
    reason:
      'Marketplace pages require a separately reviewed, platform-specific policy and adapter.',
    restrictions: [
      'No marketplace page content is read.',
      'No marketplace extraction is enabled.',
      'Do not bypass authentication, access controls, CAPTCHA, or platform restrictions.',
    ],
  })),
]

const PRIVATE_ROUTE_PATTERN =
  /(?:^|\/)(?:account|admin|auth|billing|checkout|dashboard|inbox|login|members?|messages|my-(?:account|dashboard|profile|settings)|oauth|orders|password|portal|private|profile|register|reset|settings|sign-in|sign-up|signin|signup|sso|workspace)(?:\/|$)/i

const genericRestrictions = [
  'Scanning is manual and user-triggered.',
  'Read-only observation of the active tab only.',
  'The active origin is checked before each page reader.',
  'No crawling, link following, network requests, or external data transfer.',
  'Only visible page information, approved metadata, and whitelisted Schema.org business properties are observed.',
  'No marketplace extraction, private account data, or hidden contact details are collected.',
  'A page without detected access signals is only a public-looking candidate; this is not proof of authorization.',
]

export function getWebsitePolicyRule(hostname: string): WebsitePolicyRule | null {
  const normalizedHost = normalizeHostname(hostname)

  if (!normalizedHost) {
    return null
  }

  return (
    websitePolicyRules.find((rule) =>
      rule.domains.some((domain) =>
        rule.hostMatch === 'exact'
          ? normalizedHost === domain
          : normalizedHost === domain || normalizedHost.endsWith(`.${domain}`),
      ),
    ) ?? null
  )
}

export function evaluateWebsitePolicy(
  request: PolicyEvaluationRequest,
): WebsitePolicyDecision {
  const parsedUrl = parseHttpUrl(request.url)

  if (!parsedUrl) {
    return createDecision({
      id: 'invalid-page',
      name: 'Invalid or Unsupported Page',
      category: 'unknown',
      status: 'blocked',
      reason:
        'The active tab URL is malformed, contains credentials, or uses an unsupported protocol.',
      restrictions: ['No page reader is injected.'],
    })
  }

  const hostname = normalizeHostname(parsedUrl.hostname)

  if (
    request.stage === 'observation' &&
    request.pageContext === 'origin-mismatch'
  ) {
    return createDecision({
      id: 'active-origin-mismatch',
      name: hostname,
      origin: parsedUrl.origin,
      domain: hostname,
      category: 'general',
      status: 'blocked',
      reason: 'The active page origin changed during the scan.',
      restrictions: ['No page information is returned.'],
    })
  }

  const rule = getWebsitePolicyRule(hostname)

  if (rule) {
    return createDecision({
      id: rule.id,
      name: rule.name,
      origin: parsedUrl.origin,
      domain: hostname,
      category: rule.category,
      status: rule.status,
      reason: rule.reason,
      restrictions: rule.restrictions,
    })
  }

  if (parsedUrl.protocol !== 'https:') {
    return createDecision({
      id: 'unencrypted-http',
      name: 'Unencrypted HTTP Page',
      origin: parsedUrl.origin,
      domain: hostname,
      category: 'general',
      status: 'review-required',
      reason: 'Generic observation requires HTTPS; this page is not read.',
      restrictions: ['No page reader is injected for HTTP pages.'],
    })
  }

  if (
    PRIVATE_ROUTE_PATTERN.test(parsedUrl.pathname) ||
    PRIVATE_ROUTE_PATTERN.test(parsedUrl.hash.slice(1))
  ) {
    return createDecision({
      id: 'ambiguous-private-route',
      name: 'Private or Ambiguous Page',
      origin: parsedUrl.origin,
      domain: hostname,
      category: 'general',
      status: 'review-required',
      reason:
        'The active URL resembles an account, authentication, or private route; page content is not read.',
      restrictions: ['No page reader is injected for ambiguous private routes.'],
    })
  }

  if (request.stage === 'eligibility') {
    return createDecision({
      id: 'generic-website',
      name: hostname,
      origin: parsedUrl.origin,
      domain: hostname,
      category: 'general',
      status: 'limited',
      reason:
        'A limited eligibility check is permitted for this user-selected HTTPS origin before any page information is read.',
      capabilities: ['page-eligibility'],
      accessMethod: 'activeTab',
      restrictions: genericRestrictions,
      adapterIds: ['generic-website'],
    })
  }

  if (request.pageContext === 'private-or-authenticated') {
    return createDecision({
      id: 'private-or-authenticated-page',
      name: hostname,
      origin: parsedUrl.origin,
      domain: hostname,
      category: 'general',
      status: 'blocked',
      reason:
        'Visible authentication or private-account signals were detected; page information is not read.',
      restrictions: ['No page information is returned.'],
    })
  }

  if (
    request.pageContext !== 'public-candidate' ||
    (request.pageTypeMarker !== null &&
      request.pageTypeMarker !== undefined &&
      request.pageTypeMarker !== 'general-page')
  ) {
    return createDecision({
      id: 'page-review-required',
      name: hostname,
      origin: parsedUrl.origin,
      domain: hostname,
      category: 'general',
      status: 'review-required',
      reason:
        request.pageContext === 'unsupported-page-type' ||
        (request.pageTypeMarker !== null &&
          request.pageTypeMarker !== undefined &&
          request.pageTypeMarker !== 'general-page')
          ? 'This page type has no reviewed generic adapter.'
          : 'The page context could not be verified as eligible for generic observation.',
      restrictions: ['No visible page information is read.'],
    })
  }

  return createDecision({
    id: 'generic-website',
    name: hostname,
    origin: parsedUrl.origin,
    domain: hostname,
    category: 'general',
    pageType: 'general-page',
    status: 'limited',
    reason:
    'Generic discovery is limited to approved metadata, visible information, and business-related structured data on this public-looking page.',
    capabilities: [
    'page-metadata',
    'visible-page-information',
    'visible-listing-fields',
    'structured-data-discovery',
    'public-business-contacts',
    'social-links',
    ],
    accessMethod: 'activeTab',
    restrictions: genericRestrictions,
    adapterIds: ['generic-website'],
  })
}

function createDecision(options: {
  id: string
  name: string
  origin?: string | null
  domain?: string | null
  category: WebsiteCategory
  pageType?: PageType | null
  status: PolicyStatus
  reason: string
  capabilities?: readonly AdapterCapability[]
  accessMethod?: 'activeTab' | 'none'
  restrictions: readonly string[]
  adapterIds?: readonly string[]
}): WebsitePolicyDecision {
  return {
    id: options.id,
    name: options.name,
    origin: options.origin ?? null,
    domain: options.domain ?? null,
    category: options.category,
    pageType: options.pageType ?? null,
    capabilities: options.capabilities ?? [],
    accessMethod: options.accessMethod ?? 'none',
    status: options.status,
    reason: options.reason,
    restrictions: options.restrictions,
    adapterIds: options.adapterIds ?? [],
  }
}

function parseHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value)

    if (
      (url.protocol !== 'https:' && url.protocol !== 'http:') ||
      url.username.length > 0 ||
      url.password.length > 0 ||
      !url.hostname
    ) {
      return null
    }

    return url
  } catch {
    return null
  }
}

function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/\.$/, '')
}
