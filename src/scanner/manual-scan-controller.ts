import type {
  AdapterContext,
  AdapterRegistry,
  WebsiteAdapter,
} from '../adapters/types'
import {
  adapterRegistry,
  runAdapter,
} from '../adapters/generic-website-adapter'
import { readPageEligibility } from '../content/read-page-eligibility'
import { readPageDiscoverySnapshot } from '../content/read-page-discovery-snapshot'
import type { PageDiscoverySnapshot } from '../discovery/types'
import { evaluateWebsitePolicy } from './website-policy-registry'
import type {
  PageEligibilityReadResult,
  PageDiscoveryReadResult,
  PageType,
  ScanResult,
  ScanStatus,
  WebsitePolicyDecision,
} from './types'
import { pageTypes } from './types'

export interface ActiveTabContext {
  id?: number
  url?: string
}

export interface ManualScanDependencies {
  getActiveTab: () => Promise<ActiveTabContext | null>
  readPageEligibility: (
    tabId: number,
    expectedOrigin: string,
  ) => Promise<PageEligibilityReadResult>
  readPageDiscoverySnapshot: (
    tabId: number,
    expectedOrigin: string,
    expectedSourceUrl: string,
  ) => Promise<PageDiscoveryReadResult>
  now: () => string
}

interface PageAddress {
  sourceUrl: string
  origin: string
  domain: string
}

export class ScannerAccessError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ScannerAccessError'
  }
}

function parsePageAddress(sourceUrl: string): PageAddress | null {
  try {
    const url = new URL(sourceUrl)
    if (
      (url.protocol !== 'https:' && url.protocol !== 'http:') ||
      url.username ||
      url.password ||
      !url.hostname
    ) {
      return null
    }

    url.search = ''
    url.hash = ''
    return {
      sourceUrl: url.toString(),
      origin: url.origin,
      domain: url.hostname.toLowerCase().replace(/\.$/, ''),
    }
  } catch {
    return null
  }
}

function samePageLocation(left: string, right: string): boolean {
  try {
    const leftUrl = new URL(left)
    const rightUrl = new URL(right)
    return (
      leftUrl.origin === rightUrl.origin &&
      leftUrl.pathname === rightUrl.pathname &&
      leftUrl.search === rightUrl.search
    )
  } catch {
    return false
  }
}

function isPageType(value: string | null): value is PageType {
  return value !== null && pageTypes.some((pageType) => pageType === value)
}

function isPageEligibilityResult(
  value: unknown,
): value is PageEligibilityReadResult {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const result = value as Record<string, unknown>
  return (
    typeof result.sourceUrl === 'string' &&
    typeof result.domain === 'string' &&
    typeof result.expectedOriginMatches === 'boolean' &&
    typeof result.pageContext === 'string' &&
    (result.pageTypeMarker === null ||
      typeof result.pageTypeMarker === 'string') &&
    (result.reason === null || typeof result.reason === 'string')
  )
}

function isPageDiscoverySnapshot(
  value: unknown,
): value is PageDiscoverySnapshot {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const result = value as Record<string, unknown>
  const isOneOf = (candidate: unknown, values: readonly string[]) =>
    typeof candidate === 'string' && values.includes(candidate)
  const metadataTypes = [
    'page-title',
    'meta-description',
    'canonical-url',
    'og-title',
    'og-description',
    'og-url',
    'og-site-name',
    'twitter-title',
    'twitter-description',
    'twitter-url',
    'twitter-site',
    'application-name',
  ]
  const structuredTypes = [
    'business-type',
    'business-name',
    'address',
    'email',
    'phone',
    'website',
    'social-link',
  ]
  return (
    (result.pageTitle === null || typeof result.pageTitle === 'string') &&
    typeof result.sourceUrl === 'string' &&
    typeof result.domain === 'string' &&
    typeof result.expectedOriginMatches === 'boolean' &&
    isOneOf(result.pageContext, [
      'public-candidate',
      'private-or-authenticated',
      'origin-mismatch',
      'unsupported-page-type',
      'unreadable',
    ]) &&
    result.pageType === 'general-page' &&
    typeof result.visibleText === 'string' &&
    Array.isArray(result.links) &&
    result.links.every((link) =>
      typeof link === 'object' && link !== null
      && typeof (link as Record<string, unknown>).href === 'string'
      && typeof (link as Record<string, unknown>).text === 'string') &&
    Array.isArray(result.listingCards) &&
    result.listingCards.length <= 100 &&
    result.listingCards.every((card) => {
      if (typeof card !== 'object' || card === null) {
        return false
      }
      const listing = card as Record<string, unknown>
      return typeof listing.title === 'string'
        && listing.title.length <= 180
        && typeof listing.text === 'string'
        && listing.text.length <= 2_000
        && typeof listing.sourceLocation === 'string'
        && listing.sourceLocation.length <= 512
        && typeof listing.evidenceReference === 'string'
        && listing.evidenceReference.length <= 100
        && Array.isArray(listing.links)
        && listing.links.length <= 20
        && listing.links.every((link) =>
          typeof link === 'object' && link !== null
          && typeof (link as Record<string, unknown>).href === 'string'
          && ((link as Record<string, unknown>).href as string).length <= 2_048
          && typeof (link as Record<string, unknown>).text === 'string'
          && ((link as Record<string, unknown>).text as string).length <= 160)
    }) &&
    Array.isArray(result.headings) &&
    result.headings.every((heading) =>
      typeof heading === 'object' && heading !== null
      && [1, 2].includes((heading as Record<string, unknown>).level as number)
      && typeof (heading as Record<string, unknown>).text === 'string') &&
    (result.pageTypeMarker === null ||
      typeof result.pageTypeMarker === 'string') &&
    Array.isArray(result.metadata) &&
    result.metadata.every((observation) =>
      typeof observation === 'object' && observation !== null
      && isOneOf((observation as Record<string, unknown>).type, metadataTypes)
      && typeof (observation as Record<string, unknown>).value === 'string'
      && isOneOf((observation as Record<string, unknown>).sourceType, [
        'document-title',
        'meta-tag',
        'canonical-link',
      ])
      && typeof (observation as Record<string, unknown>).sourceLocation === 'string') &&
    Array.isArray(result.structuredObservations) &&
    result.structuredObservations.every((observation) => {
      if (typeof observation !== 'object' || observation === null) {
        return false
      }
      const structured = observation as Record<string, unknown>
      return isOneOf(structured.type, structuredTypes)
        && typeof structured.value === 'string'
        && typeof structured.entityType === 'string'
        && isOneOf(structured.sourceType, ['json-ld', 'microdata', 'rdfa'])
        && typeof structured.sourceLocation === 'string'
        && typeof structured.evidenceReference === 'string'
    }) &&
    ['available', 'none', 'malformed', 'partial'].includes(
      result.structuredDataStatus as string,
    ) &&
    (result.businessContextEvidence === null
      || typeof result.businessContextEvidence === 'string') &&
    (result.reason === null || typeof result.reason === 'string')
  )
}

function policyStatusToScanStatus(status: WebsitePolicyDecision['status']): ScanStatus {
  switch (status) {
    case 'supported':
    case 'limited':
      return 'completed'
    case 'review-required':
      return 'review-required'
    case 'blocked':
      return 'blocked'
  }
}

function makeResult(
  policy: WebsitePolicyDecision,
  now: string,
  values: {
    scanStatus: ScanStatus
    message: string
    pageTitle?: string | null
    sourceUrl?: string | null
    domain?: string | null
    pageType?: PageType | null
    adapter?: WebsiteAdapter | null
    extractedFields?: ScanResult['extractedFields']
    discovery?: ScanResult['discovery']
    supportedCapabilities?: ScanResult['supportedCapabilities']
    pageTypeSource?: ScanResult['provenance']['pageTypeSource']
  },
): ScanResult {
  return {
    pageTitle: values.pageTitle ?? null,
    sourceUrl: values.sourceUrl ?? null,
    domain: values.domain ?? policy.domain,
    pageType: values.pageType ?? policy.pageType,
    scanStatus: values.scanStatus,
    policy,
    supportedCapabilities: values.supportedCapabilities ?? [],
    extractedFields: values.extractedFields ?? [],
    discovery: values.discovery ?? null,
    provenance: {
      initiatedBy: 'user',
      accessMethod: policy.accessMethod,
      policyId: policy.id,
      policyStatus: policy.status,
      adapterId: values.adapter?.id ?? null,
      adapterVersion: values.adapter?.version ?? null,
      pageTypeSource: values.pageTypeSource ?? null,
      scannedAt: now,
    },
    message: values.message,
  }
}

function decisionWithoutAdapter(
  policy: WebsitePolicyDecision,
  reason: string,
): WebsitePolicyDecision {
  return {
    ...policy,
    status: 'review-required',
    capabilities: [],
    accessMethod: 'none',
    reason,
    adapterIds: [],
  }
}

function buildAdapterContext(options: {
  pageTitle: string | null
  sourceUrl: string
  domain: string
  origin: string
  pageType: PageType
  discoveredAt: string
  requestedCapabilities: AdapterContext['requestedCapabilities']
  observation?: PageDiscoverySnapshot
}): AdapterContext {
  return {
    pageTitle: options.pageTitle,
    sourceUrl: options.sourceUrl,
    domain: options.domain,
    origin: options.origin,
    pageType: options.pageType,
    discoveredAt: options.discoveredAt,
    requestedCapabilities: options.requestedCapabilities,
    ...(options.observation ? { observation: options.observation } : {}),
  }
}

export async function runManualScan(
  dependencies: ManualScanDependencies,
  registry: AdapterRegistry = adapterRegistry,
): Promise<ScanResult> {
  const now = dependencies.now()
  let tab: ActiveTabContext | null

  try {
    tab = await dependencies.getActiveTab()
  } catch (error) {
    const policy = evaluateWebsitePolicy({ url: '', stage: 'eligibility' })
    return makeResult(policy, now, {
      scanStatus: 'failed',
      message: error instanceof Error
        ? `Unable to access the active tab: ${error.message}`
        : 'Unable to access the active tab.',
    })
  }

  if (!tab?.url) {
    const policy = evaluateWebsitePolicy({ url: '', stage: 'eligibility' })
    return makeResult(policy, now, {
      scanStatus: 'failed',
      message: tab
        ? 'The active tab has no readable URL. No page content was read.'
        : 'No active browser tab is available to scan.',
    })
  }

  const initialPolicy = evaluateWebsitePolicy({
    url: tab.url,
    stage: 'eligibility',
  })
  const tabAddress = parsePageAddress(tab.url)
  if (!tabAddress) {
    return makeResult(initialPolicy, now, {
      scanStatus: 'blocked',
      message: initialPolicy.reason,
    })
  }

  if (initialPolicy.status !== 'limited' || !tabAddress.origin) {
    return makeResult(initialPolicy, now, {
      scanStatus: policyStatusToScanStatus(initialPolicy.status),
      sourceUrl: tabAddress.sourceUrl,
      domain: tabAddress.domain,
      message: initialPolicy.reason,
    })
  }

  if (tab.id === undefined || tab.id < 0) {
    return makeResult(initialPolicy, now, {
      scanStatus: 'failed',
      sourceUrl: tabAddress.sourceUrl,
      domain: tabAddress.domain,
      message: 'Chrome did not provide a valid active-tab ID.',
    })
  }

  const eligibilityContext = buildAdapterContext({
    pageTitle: null,
    sourceUrl: tabAddress.sourceUrl,
    domain: tabAddress.domain,
    origin: tabAddress.origin,
    pageType: 'general-page',
    discoveredAt: now,
    requestedCapabilities: ['page-eligibility'],
  })
  const eligibilityAdapter = registry.select(
    initialPolicy,
    eligibilityContext,
  )

  if (!eligibilityAdapter) {
    const policy = decisionWithoutAdapter(
      initialPolicy,
      'No reviewed adapter supports the eligibility capability for this origin.',
    )
    return makeResult(policy, now, {
      scanStatus: 'review-required',
      sourceUrl: tabAddress.sourceUrl,
      domain: tabAddress.domain,
      message: policy.reason,
    })
  }

  let eligibility: unknown
  try {
    eligibility = await dependencies.readPageEligibility(
      tab.id,
      tabAddress.origin,
    )
  } catch (error) {
    return makeResult(initialPolicy, now, {
      scanStatus:
        error instanceof ScannerAccessError ? 'permission-required' : 'failed',
      sourceUrl: tabAddress.sourceUrl,
      domain: tabAddress.domain,
      adapter: eligibilityAdapter,
      message: error instanceof Error
        ? error.message
        : 'Page eligibility could not be checked. No page information was read.',
    })
  }

  if (!isPageEligibilityResult(eligibility)) {
    return makeResult(initialPolicy, now, {
      scanStatus: 'failed',
      sourceUrl: tabAddress.sourceUrl,
      domain: tabAddress.domain,
      adapter: eligibilityAdapter,
      message: 'Chrome returned invalid page eligibility data.',
    })
  }

  const eligibilityAddress = parsePageAddress(eligibility.sourceUrl)
  if (
    !eligibilityAddress ||
    !eligibility.expectedOriginMatches ||
    eligibilityAddress.origin !== tabAddress.origin ||
    eligibilityAddress.domain !== tabAddress.domain ||
    !samePageLocation(tab.url, eligibility.sourceUrl)
  ) {
    const policy = evaluateWebsitePolicy({
      url: eligibility.sourceUrl,
      stage: 'observation',
      pageContext: 'origin-mismatch',
    })
    return makeResult(policy, now, {
      scanStatus: 'blocked',
      sourceUrl: eligibilityAddress?.sourceUrl ?? null,
      domain: eligibilityAddress?.domain ?? null,
      adapter: eligibilityAdapter,
      message: 'The active page origin or location changed during eligibility checking.',
    })
  }

  const observationPolicy = evaluateWebsitePolicy({
    url: eligibility.sourceUrl,
    stage: 'observation',
    pageContext: eligibility.pageContext,
    pageTypeMarker: eligibility.pageTypeMarker,
  })
  if (observationPolicy.status !== 'limited') {
    return makeResult(observationPolicy, now, {
      scanStatus: policyStatusToScanStatus(observationPolicy.status),
      sourceUrl: eligibilityAddress.sourceUrl,
      domain: eligibilityAddress.domain,
      pageType: isPageType(eligibility.pageTypeMarker)
        ? eligibility.pageTypeMarker
        : null,
      adapter: eligibilityAdapter,
      pageTypeSource: eligibility.pageTypeMarker ? 'page-marker' : null,
      message: eligibility.reason ?? observationPolicy.reason,
    })
  }

  const observationContext = buildAdapterContext({
    pageTitle: null,
    sourceUrl: eligibilityAddress.sourceUrl,
    domain: eligibilityAddress.domain,
    origin: eligibilityAddress.origin,
    pageType: 'general-page',
    discoveredAt: now,
    requestedCapabilities: observationPolicy.capabilities,
  })
  const observationAdapter = registry.select(
    observationPolicy,
    observationContext,
  )
  if (!observationAdapter) {
    const policy = decisionWithoutAdapter(
      observationPolicy,
      'No reviewed adapter supports the approved page-observation capabilities.',
    )
    return makeResult(policy, now, {
      scanStatus: 'review-required',
      sourceUrl: eligibilityAddress.sourceUrl,
      domain: eligibilityAddress.domain,
      pageType: 'general-page',
      adapter: eligibilityAdapter,
      message: policy.reason,
    })
  }

  let pageDiscoverySnapshot: unknown
  try {
    pageDiscoverySnapshot = await dependencies.readPageDiscoverySnapshot(
      tab.id,
      eligibilityAddress.origin,
      eligibility.sourceUrl,
    )
  } catch (error) {
    return makeResult(observationPolicy, now, {
      scanStatus:
        error instanceof ScannerAccessError ? 'permission-required' : 'failed',
      sourceUrl: eligibilityAddress.sourceUrl,
      domain: eligibilityAddress.domain,
      pageType: 'general-page',
      adapter: observationAdapter,
      message: error instanceof Error
        ? error.message
        : 'Public page discovery information could not be read.',
    })
  }

  if (!isPageDiscoverySnapshot(pageDiscoverySnapshot)) {
    return makeResult(observationPolicy, now, {
      scanStatus: 'failed',
      sourceUrl: eligibilityAddress.sourceUrl,
      domain: eligibilityAddress.domain,
      pageType: 'general-page',
      adapter: observationAdapter,
      message: 'Chrome returned invalid page discovery information.',
    })
  }

  const informationAddress = parsePageAddress(pageDiscoverySnapshot.sourceUrl)
  if (
    !informationAddress ||
    !pageDiscoverySnapshot.expectedOriginMatches ||
    informationAddress.origin !== eligibilityAddress.origin ||
    informationAddress.domain !== eligibilityAddress.domain ||
    pageDiscoverySnapshot.domain !== informationAddress.domain ||
    !samePageLocation(eligibility.sourceUrl, pageDiscoverySnapshot.sourceUrl)
  ) {
    const policy = evaluateWebsitePolicy({
      url: pageDiscoverySnapshot.sourceUrl,
      stage: 'observation',
      pageContext: 'origin-mismatch',
    })
    return makeResult(policy, now, {
      scanStatus: 'blocked',
      sourceUrl: informationAddress?.sourceUrl ?? null,
      domain: informationAddress?.domain ?? null,
      adapter: observationAdapter,
      message: 'Page provenance changed before discovery information was returned.',
    })
  }

  if (pageDiscoverySnapshot.pageContext !== 'public-candidate') {
    const policy = evaluateWebsitePolicy({
      url: pageDiscoverySnapshot.sourceUrl,
      stage: 'observation',
      pageContext: pageDiscoverySnapshot.pageContext,
      pageTypeMarker: pageDiscoverySnapshot.pageTypeMarker,
    })
    return makeResult(policy, now, {
      scanStatus: policyStatusToScanStatus(policy.status),
      sourceUrl: informationAddress.sourceUrl,
      domain: informationAddress.domain,
      adapter: observationAdapter,
      message: pageDiscoverySnapshot.reason ?? policy.reason,
    })
  }

  const finalPolicy = evaluateWebsitePolicy({
    url: pageDiscoverySnapshot.sourceUrl,
    stage: 'observation',
    pageContext: pageDiscoverySnapshot.pageContext,
    pageTypeMarker: pageDiscoverySnapshot.pageTypeMarker,
  })
  if (finalPolicy.status !== 'limited') {
    return makeResult(finalPolicy, now, {
      scanStatus: policyStatusToScanStatus(finalPolicy.status),
      sourceUrl: informationAddress.sourceUrl,
      domain: informationAddress.domain,
      adapter: observationAdapter,
      message: finalPolicy.reason,
    })
  }

  const finalContext = buildAdapterContext({
    pageTitle: pageDiscoverySnapshot.pageTitle,
    sourceUrl: informationAddress.sourceUrl,
    domain: informationAddress.domain,
    origin: informationAddress.origin,
    pageType: 'general-page',
    discoveredAt: now,
    requestedCapabilities: finalPolicy.capabilities,
    observation: pageDiscoverySnapshot,
  })

  try {
    const output = await runAdapter(
      observationAdapter,
      finalContext,
      finalPolicy,
    )
    return makeResult(finalPolicy, now, {
      scanStatus: 'completed',
      pageTitle: pageDiscoverySnapshot.pageTitle,
      sourceUrl: informationAddress.sourceUrl,
      domain: informationAddress.domain,
      pageType: 'general-page',
      adapter: observationAdapter,
      extractedFields: output.extractedFields,
      discovery: output.discovery,
      supportedCapabilities: finalPolicy.capabilities,
      pageTypeSource: pageDiscoverySnapshot.pageTypeMarker
        ? 'page-marker'
        : 'generic-fallback',
      message: output.discovery.status === 'no-information'
        ? 'Scan completed. No supported metadata, structured business information, or public business contacts were found.'
        : output.discovery.status === 'partial'
          ? 'Scan completed with partial discovery; some structured information was unavailable or malformed.'
          : 'Generic page discovery completed. Verify all source information before relying on it.',
    })
  } catch (error) {
    return makeResult(finalPolicy, now, {
      scanStatus: 'failed',
      sourceUrl: informationAddress.sourceUrl,
      domain: informationAddress.domain,
      pageType: 'general-page',
      adapter: observationAdapter,
      message: error instanceof Error
        ? `The generic website adapter failed: ${error.message}`
        : 'The generic website adapter failed.',
    })
  }
}

export async function scanActiveTab(): Promise<ScanResult> {
  if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) {
    const policy = evaluateWebsitePolicy({ url: '', stage: 'eligibility' })
    return makeResult(policy, new Date().toISOString(), {
      scanStatus: 'failed',
      message: 'Manual scanning is available only from the Chrome extension popup.',
    })
  }

  try {
    return await runManualScan({
      async getActiveTab() {
        const [tab] = await chrome.tabs.query({
          active: true,
          lastFocusedWindow: true,
        })
        if (!tab) {
          return null
        }
        return {
          ...(tab.id === undefined ? {} : { id: tab.id }),
          ...(tab.url === undefined ? {} : { url: tab.url }),
        }
      },
      async readPageEligibility(tabId, expectedOrigin) {
        try {
          const [injection] = await chrome.scripting.executeScript({
            target: { tabId },
            func: readPageEligibility,
            args: [expectedOrigin],
          })
          if (!injection?.result) {
            throw new ScannerAccessError(
              'Chrome returned no page eligibility result.',
            )
          }
          return injection.result
        } catch (error) {
          if (error instanceof ScannerAccessError) {
            throw error
          }
          throw new ScannerAccessError(
            'Chrome denied the limited eligibility check or the tab is protected.',
          )
        }
      },
      async readPageDiscoverySnapshot(
        tabId,
        expectedOrigin,
        expectedSourceUrl,
      ) {
        try {
          const [injection] = await chrome.scripting.executeScript({
            target: { tabId },
            func: readPageDiscoverySnapshot,
            args: [expectedOrigin, expectedSourceUrl],
          })
          if (!injection?.result) {
            throw new ScannerAccessError(
              'Chrome returned no page discovery information.',
            )
          }
          return injection.result
        } catch (error) {
          if (error instanceof ScannerAccessError) {
            throw error
          }
          throw new ScannerAccessError(
            'Chrome denied access to page discovery information.',
          )
        }
      },
      now: () => new Date().toISOString(),
    })
  } catch (error) {
    const policy = evaluateWebsitePolicy({ url: '', stage: 'eligibility' })
    return makeResult(policy, new Date().toISOString(), {
      scanStatus: 'failed',
      message: error instanceof Error
        ? `The manual scan could not be completed: ${error.message}`
        : 'The manual scan could not be completed.',
    })
  }
}
