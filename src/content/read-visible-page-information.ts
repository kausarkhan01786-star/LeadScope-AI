import type {
  PageContextStatus,
  VisiblePageInformationResult,
} from '../scanner/types'

export function readVisiblePageInformation(
  expectedOrigin: string,
  expectedSourceUrl: string,
  page: Document = document,
): VisiblePageInformationResult {
  const privateRoutePattern =
    /(?:^|\/)(?:account|admin|auth|billing|checkout|dashboard|inbox|login|messages|oauth|password|profile|register|reset|settings|sign-in|sign-up|signin|signup|sso)(?:\/|$)/i
  const authenticatedControlPattern =
    /\b(?:log\s*out|sign\s*out|log\s*off|my\s+account|account(?:\s+settings|\s+menu)?|my\s+profile|profile\s+menu|my\s+dashboard)\b/i

  const emptyResult = (
    emptySourceUrl: string,
    emptyDomain: string,
    originMatches: boolean,
    pageContext: PageContextStatus,
    pageTypeMarker: string | null,
    reason: string,
  ): VisiblePageInformationResult => ({
    pageTitle: null,
    sourceUrl: emptySourceUrl,
    domain: emptyDomain,
    expectedOriginMatches: originMatches,
    pageContext,
    pageTypeMarker,
    pageDescription: null,
    headings: [],
    reason,
  })

  const samePageLocation = (left: string, right: string): boolean => {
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

  const sourceUrl = location.href
  const domain = location.hostname.toLowerCase().replace(/\.$/, '')
  const expectedOriginMatches = location.origin === expectedOrigin

  if (!expectedOriginMatches || !samePageLocation(sourceUrl, expectedSourceUrl)) {
    return emptyResult(
      sourceUrl,
      domain,
      expectedOriginMatches,
      'origin-mismatch',
      null,
      'The active page changed after eligibility was checked.',
    )
  }

  if (
    privateRoutePattern.test(location.pathname) ||
    privateRoutePattern.test(location.hash.slice(1))
  ) {
    return emptyResult(
      sourceUrl,
      domain,
      expectedOriginMatches,
      'private-or-authenticated',
      null,
      'The active page is on an ambiguous private route.',
    )
  }

  if (!page.body) {
    return emptyResult(
      sourceUrl,
      domain,
      expectedOriginMatches,
      'unreadable',
      null,
      'The page has no readable document body.',
    )
  }

  const isVisible = (element: Element): boolean => {
    if (element.getClientRects().length === 0) {
      return false
    }

    let current: Element | null = element
    while (current) {
      if (
        current.hasAttribute('hidden') ||
        current.getAttribute('aria-hidden') === 'true'
      ) {
        return false
      }

      const style = page.defaultView?.getComputedStyle(current)
      if (
        style?.display === 'none' ||
        style?.visibility === 'hidden' ||
        style?.opacity === '0'
      ) {
        return false
      }
      current = current.parentElement
    }

    return true
  }

  const hasVisiblePasswordField = Array.from(
    page.querySelectorAll<HTMLInputElement>('input[type="password"]'),
  ).some(isVisible)
  const hasAuthenticatedControl = Array.from(
    page.querySelectorAll<HTMLElement>('a[href], button, [role="button"]'),
  ).some(
    (element) => {
      const label = [
        element.innerText,
        element.getAttribute('aria-label'),
        element.getAttribute('title'),
      ].filter(Boolean).join(' ')
      return isVisible(element) && authenticatedControlPattern.test(label)
    },
  )

  if (hasVisiblePasswordField || hasAuthenticatedControl) {
    return emptyResult(
      sourceUrl,
      domain,
      expectedOriginMatches,
      'private-or-authenticated',
      null,
      'Visible authentication or account controls appeared before page reading.',
    )
  }

  const pageTypeMarker =
    page.querySelector<HTMLMetaElement>(
      'meta[name="leadscope-page-type"]',
    )?.content?.trim() || null
  if (pageTypeMarker && pageTypeMarker !== 'general-page') {
    return emptyResult(
      sourceUrl,
      domain,
      expectedOriginMatches,
      'unsupported-page-type',
      pageTypeMarker,
      'The page type changed or is not supported by the generic adapter.',
    )
  }

  const headings = Array.from(page.querySelectorAll<HTMLElement>('h1, h2'))
    .filter(isVisible)
    .map((heading) => heading.innerText.replace(/\s+/g, ' ').trim().slice(0, 160))
    .filter(Boolean)
    .filter((heading, index, values) => values.indexOf(heading) === index)
    .slice(0, 8)

  return {
    pageTitle: page.title.trim().slice(0, 200) || null,
    sourceUrl,
    domain,
    expectedOriginMatches,
    pageContext: 'public-candidate',
    pageTypeMarker,
    pageDescription:
      page
        .querySelector<HTMLMetaElement>('meta[name="description"]')
        ?.content?.replace(/\s+/g, ' ')
        .trim()
        .slice(0, 300) || null,
    headings,
    reason: null,
  }
}
