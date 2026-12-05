import type { AdapterRegistry, WebsiteAdapter } from '../adapters/types'
import { adapterRegistry, runAdapter } from '../adapters/approved-test-generic-adapter'
import { readPageMetadata } from '../content/read-page-metadata'
import { readVisibleContactPage } from '../content/read-visible-contact-page'
import { extractContactsFromPage, unavailableContactExtraction } from '../contacts/contact-extractor'
import type { ContactExtractionResult, ContactPageSnapshot } from '../contacts/types'
import {
  getWebsitePolicy,
  normalizeHostname,
  unsupportedWebsitePolicy,
} from './website-policy-registry'
import type {
  PageType,
  PlatformSupportStatus,
  ReadPageMetadataResult,
  ScanResult,
  ScanStatus,
  WebsitePolicy,
} from './types'
import { pageTypes } from './types'

export interface ActiveTabContext {
  id?: number
  url?: string
  title?: string
}

export interface ManualScanDependencies {
  getActiveTab: () => Promise<ActiveTabContext | null>
  readPageMetadata: (
    tabId: number,
    expectedHostname: string,
  ) => Promise<ReadPageMetadataResult>
  readVisibleContactPage?: (
    tabId: number,
    expectedHostname: string,
    pageType: PageType,
  ) => Promise<ContactPageSnapshot>
  now: () => string
}

export class ScannerAccessError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ScannerAccessError'
  }
}

function isPageType(value: string | null): value is PageType {
  return value !== null && pageTypes.some((pageType) => pageType === value)
}

function parseHttpPageUrl(sourceUrl: string): { sourceUrl: string; domain: string } | null {
  let url: URL
  try {
    url = new URL(sourceUrl)
  } catch {
    return null
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null
  }

  url.username = ''
  url.password = ''
  url.search = ''
  url.hash = ''
  return {
    sourceUrl: url.toString(),
    domain: normalizeHostname(url.hostname),
  }
}

function samePageLocation(left: string, right: string): boolean {
  try {
    const leftUrl = new URL(left)
    const rightUrl = new URL(right)
    return leftUrl.origin === rightUrl.origin
      && leftUrl.pathname === rightUrl.pathname
      && leftUrl.search === rightUrl.search
  } catch {
    return false
  }
}

function statusForPolicy(status: PlatformSupportStatus): ScanStatus {
  switch (status) {
    case 'Supported':
      return 'completed'
    case 'Requires Authorization':
      return 'requires-authorization'
    case 'Restricted':
      return 'restricted'
    case 'Unsupported':
      return 'unsupported'
  }
}

function makeResult(
  policy: WebsitePolicy,
  now: string,
  values: Partial<Pick<ScanResult, 'pageTitle' | 'sourceUrl' | 'domain' | 'pageType'>> & {
    scanStatus: ScanStatus
    message: string
    adapter?: WebsiteAdapter
    extractedFields?: ScanResult['extractedFields']
    contacts?: ContactExtractionResult
    pageTypeSource?: ScanResult['provenance']['pageTypeSource']
  },
): ScanResult {
  return {
    pageTitle: values.pageTitle ?? null,
    sourceUrl: values.sourceUrl ?? null,
    domain: values.domain ?? null,
    pageType: values.pageType ?? null,
    scanStatus: values.scanStatus,
    extractedFields: values.extractedFields ?? [],
    contacts: values.contacts ?? unavailableContactExtraction(
      'not-authorized',
      'Contact extraction is not approved for this page; no contact data was inspected.',
    ),
    provenance: {
      initiatedBy: 'user',
      accessMethod: 'activeTab',
      policyId: policy.id,
      supportStatus: policy.supportStatus,
      adapterId: values.adapter?.id ?? null,
      adapterVersion: values.adapter?.version ?? null,
      pageTypeSource: values.pageTypeSource ?? null,
      scannedAt: now,
    },
    message: values.message,
  }
}

function blockedMessage(policy: WebsitePolicy): string {
  switch (policy.supportStatus) {
    case 'Requires Authorization':
      return `${policy.name} is blocked until platform access and policy authorization are reviewed.`
    case 'Restricted':
      return `${policy.name} is restricted. No page content was read.`
    case 'Unsupported':
      return 'This domain is not explicitly approved. No page content was read.'
    case 'Supported':
      return 'This page is not supported by an approved adapter. No page content was read.'
  }
}

function isReadPageMetadataResult(value: unknown): value is ReadPageMetadataResult {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const metadata = value as Record<string, unknown>
  return (metadata.pageTitle === null || typeof metadata.pageTitle === 'string')
    && typeof metadata.sourceUrl === 'string'
    && typeof metadata.domain === 'string'
    && (metadata.pageTypeMarker === null || typeof metadata.pageTypeMarker === 'string')
    && typeof metadata.expectedHostMatches === 'boolean'
}

function isContactPageSnapshot(value: unknown): value is ContactPageSnapshot {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const snapshot = value as Record<string, unknown>
  return (snapshot.pageTitle === null || typeof snapshot.pageTitle === 'string')
    && typeof snapshot.sourceUrl === 'string'
    && typeof snapshot.domain === 'string'
    && typeof snapshot.expectedHostMatches === 'boolean'
    && typeof snapshot.pageType === 'string'
    && typeof snapshot.visibleText === 'string'
    && Array.isArray(snapshot.headings)
    && snapshot.headings.every((heading) => typeof heading === 'object'
      && heading !== null
      && ((heading as Record<string, unknown>).level === 1
        || (heading as Record<string, unknown>).level === 2)
      && typeof (heading as Record<string, unknown>).text === 'string')
    && Array.isArray(snapshot.links)
    && snapshot.links.every((link) => typeof link === 'object'
      && link !== null
      && typeof (link as Record<string, unknown>).href === 'string'
      && typeof (link as Record<string, unknown>).text === 'string')
}

function mapReadFailure(error: unknown, policy: WebsitePolicy, now: string, context: {
  pageTitle: string | null
  sourceUrl: string
  domain: string
}): ScanResult {
  const accessDenied = error instanceof ScannerAccessError
  return makeResult(policy, now, {
    ...context,
    scanStatus: accessDenied ? 'permission-required' : 'failed',
    message: error instanceof Error
      ? error.message
      : 'Page metadata could not be read. No page content was saved.',
  })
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
    return makeResult(unsupportedWebsitePolicy, now, {
      scanStatus: 'failed',
      message: error instanceof Error
        ? `Unable to access the active tab: ${error.message}`
        : 'Unable to access the active tab.',
    })
  }

  if (!tab) {
    return makeResult(unsupportedWebsitePolicy, now, {
      scanStatus: 'failed',
      message: 'No active browser tab is available to scan.',
    })
  }

  if (!tab.url) {
    return makeResult(unsupportedWebsitePolicy, now, {
      pageTitle: tab.title ?? null,
      scanStatus: 'failed',
      message: 'The active tab has no readable URL. No page content was read.',
    })
  }

  const tabAddress = parseHttpPageUrl(tab.url)
  if (!tabAddress) {
    return makeResult(unsupportedWebsitePolicy, now, {
      pageTitle: tab.title ?? null,
      scanStatus: 'unsupported',
      message: 'A regular HTTP or HTTPS page is required. No page content was read.',
    })
  }

  if (tab.id === undefined || tab.id < 0) {
    return makeResult(unsupportedWebsitePolicy, now, {
      pageTitle: tab.title?.trim() || null,
      sourceUrl: tabAddress.sourceUrl,
      domain: tabAddress.domain,
      scanStatus: 'failed',
      message: 'Chrome did not provide a valid active-tab ID.',
    })
  }

  const domain = tabAddress.domain
  const sourceUrl = tabAddress.sourceUrl
  const policy = getWebsitePolicy(domain)

  if (policy.supportStatus !== 'Supported') {
    return makeResult(policy, now, {
      pageTitle: tab.title?.trim() || null,
      sourceUrl,
      domain,
      scanStatus: statusForPolicy(policy.supportStatus),
      message: blockedMessage(policy),
    })
  }

  if (!policy.allowedCapabilities.includes('page-metadata')) {
    return makeResult(policy, now, {
      pageTitle: tab.title?.trim() || null,
      sourceUrl,
      domain,
      scanStatus: 'unsupported',
      message: 'This policy does not allow page metadata access. No page content was read.',
    })
  }

  let pageMetadata: unknown
  try {
    pageMetadata = await dependencies.readPageMetadata(tab.id, domain)
  } catch (error) {
    return mapReadFailure(error, policy, now, {
      pageTitle: tab.title?.trim() || null,
      sourceUrl,
      domain,
    })
  }

  if (!isReadPageMetadataResult(pageMetadata)) {
    return makeResult(policy, now, {
      pageTitle: tab.title?.trim() || null,
      sourceUrl,
      domain,
      scanStatus: 'failed',
      message: 'Chrome returned invalid page metadata. No fields were extracted.',
    })
  }

  const capturedAddress = parseHttpPageUrl(pageMetadata.sourceUrl)
  const capturedDomain = normalizeHostname(pageMetadata.domain)
  if (!capturedAddress || capturedAddress.domain !== capturedDomain) {
    return makeResult(policy, now, {
      pageTitle: tab.title?.trim() || null,
      sourceUrl,
      domain,
      scanStatus: 'failed',
      message: 'Page metadata did not contain a valid matching source URL. No fields were extracted.',
    })
  }

  if (!pageMetadata.expectedHostMatches || capturedDomain !== domain) {
    const actualPolicy = getWebsitePolicy(capturedDomain)
    const actualStatus = actualPolicy.supportStatus === 'Supported'
      ? 'failed'
      : statusForPolicy(actualPolicy.supportStatus)
    return makeResult(actualPolicy, now, {
      pageTitle: null,
      sourceUrl: capturedAddress.sourceUrl,
      domain: capturedDomain,
      scanStatus: actualStatus,
      message: actualPolicy.supportStatus === 'Supported'
        ? 'The active tab changed during the scan. No fields were extracted; try again.'
        : blockedMessage(actualPolicy),
    })
  }

  const pageType = isPageType(pageMetadata.pageTypeMarker)
    ? pageMetadata.pageTypeMarker
    : null
  const context = {
    pageTitle: pageMetadata.pageTitle,
    sourceUrl: capturedAddress.sourceUrl,
    domain,
    pageType,
  }

  if (!pageType) {
    return makeResult(policy, now, {
      ...context,
      scanStatus: 'unsupported',
      message: 'The approved test page has no recognized page-type marker. No fields were extracted.',
    })
  }

  const adapter = registry.select(policy, { ...context, pageType })
  if (!adapter) {
    return makeResult(policy, now, {
      ...context,
      pageType,
      scanStatus: 'unsupported',
      message: blockedMessage(policy),
    })
  }

  try {
    let contacts = unavailableContactExtraction(
      'not-authorized',
      'Contact extraction is disabled until a test domain is explicitly approved for that capability.',
    )
    if (policy.allowedCapabilities.includes('public-business-contacts')
      && adapter.capabilities.includes('public-business-contacts')) {
      if (!dependencies.readVisibleContactPage) {
        return makeResult(policy, now, {
          ...context,
          pageType,
          scanStatus: 'failed',
          adapter,
          message: 'The approved contact reader is unavailable. No contact data was accessed.',
        })
      }

      let contactSnapshot: unknown
      try {
        contactSnapshot = await dependencies.readVisibleContactPage(tab.id, domain, pageType)
      } catch (error) {
        return makeResult(policy, now, {
          ...context,
          pageType,
          scanStatus: error instanceof ScannerAccessError ? 'permission-required' : 'failed',
          adapter,
          message: error instanceof Error
            ? error.message
            : 'Visible contact information could not be read.',
        })
      }

      if (!isContactPageSnapshot(contactSnapshot)) {
        return makeResult(policy, now, {
          ...context,
          pageType,
          scanStatus: 'failed',
          adapter,
          message: 'The contact reader returned invalid page data. No contacts were extracted.',
        })
      }

      const contactAddress = parseHttpPageUrl(contactSnapshot.sourceUrl)
      if (!contactSnapshot.expectedHostMatches
        || normalizeHostname(contactSnapshot.domain) !== domain
        || contactAddress?.domain !== domain
        || !samePageLocation(contactSnapshot.sourceUrl, pageMetadata.sourceUrl)
        || contactSnapshot.pageType !== pageType) {
        return makeResult(policy, now, {
          ...context,
          pageType,
          scanStatus: 'failed',
          adapter,
          message: 'Contact page provenance did not match the approved page. No contacts were extracted.',
        })
      }

      contacts = extractContactsFromPage(contactSnapshot, pageType, now)
      if (contacts.status === 'invalid-source') {
        return makeResult(policy, now, {
          ...context,
          pageType,
          scanStatus: 'failed',
          adapter,
          contacts,
          message: contacts.unavailableReason ?? 'Contact page URL validation failed.',
        })
      }
    }

    const output = await runAdapter(adapter, { ...context, pageType })
    return makeResult(policy, now, {
      ...context,
      pageType,
      scanStatus: 'completed',
      adapter,
      extractedFields: output.extractedFields,
      contacts,
      pageTypeSource: 'approved-test-meta',
      message: contacts.status === 'extracted'
        ? 'Manual scan completed with publicly visible contact fields.'
        : contacts.status === 'no-contact-data'
          ? 'Manual scan completed; no supported contact details were visible.'
          : 'Metadata-only test scan completed. Contact extraction is not approved for this page.',
    })
  } catch (error) {
    return makeResult(policy, now, {
      ...context,
      pageType,
      scanStatus: 'failed',
      adapter,
      message: error instanceof Error
        ? `The approved test adapter failed: ${error.message}`
        : 'The approved test adapter failed.',
    })
  }
}

export async function scanActiveTab(): Promise<ScanResult> {
  if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) {
    return makeResult(unsupportedWebsitePolicy, new Date().toISOString(), {
      scanStatus: 'failed',
      message: 'Manual scanning is available only from the Chrome extension popup.',
    })
  }

  try {
    return await runManualScan({
      async getActiveTab() {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
        if (!tab) {
          return null
        }
        return {
          ...(tab.id === undefined ? {} : { id: tab.id }),
          ...(tab.url === undefined ? {} : { url: tab.url }),
          ...(tab.title === undefined ? {} : { title: tab.title }),
        }
      },
      async readPageMetadata(tabId, expectedHostname) {
        try {
          const [injection] = await chrome.scripting.executeScript({
            target: { tabId },
            func: readPageMetadata,
            args: [expectedHostname],
          })
          if (!injection?.result) {
            throw new ScannerAccessError('Chrome returned no page metadata. No page content was saved.')
          }
          return injection.result
        } catch (error) {
          if (error instanceof ScannerAccessError) {
            throw error
          }
          throw new ScannerAccessError(
            'Chrome denied page access or the tab is protected. No page content was read.',
          )
        }
      },
      async readVisibleContactPage(tabId, expectedHostname, pageType) {
        try {
          const [injection] = await chrome.scripting.executeScript({
            target: { tabId },
            func: readVisibleContactPage,
            args: [expectedHostname, pageType],
          })
          if (!injection?.result) {
            throw new ScannerAccessError('Chrome returned no visible contact data.')
          }
          return injection.result
        } catch (error) {
          if (error instanceof ScannerAccessError) {
            throw error
          }
          throw new ScannerAccessError(
            'Chrome denied access to visible contact data. No contact information was read.',
          )
        }
      },
      now: () => new Date().toISOString(),
    })
  } catch (error) {
    return makeResult(unsupportedWebsitePolicy, new Date().toISOString(), {
      scanStatus: 'failed',
      message: error instanceof Error
        ? `The manual scan could not be completed: ${error.message}`
        : 'The manual scan could not be completed.',
    })
  }
}
