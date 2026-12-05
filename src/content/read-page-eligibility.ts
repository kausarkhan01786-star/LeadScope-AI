import type {
  PageContextStatus,
  PageEligibilityReadResult,
} from '../scanner/types'

export function readPageEligibility(
  expectedOrigin: string,
  page: Document = document,
): PageEligibilityReadResult {
  const privateRoutePattern =
    /(?:^|\/)(?:account|admin|auth|billing|checkout|dashboard|inbox|login|members?|messages|my-(?:account|dashboard|profile|settings)|oauth|orders|password|portal|private|profile|register|reset|settings|sign-in|sign-up|signin|signup|sso|workspace)(?:\/|$)/i
  const authenticatedControlPattern =
    /\b(?:log\s*out|sign\s*out|log\s*off|my\s+account|account(?:\s+settings|\s+menu)?|my\s+profile|profile\s+menu|my\s+dashboard|switch\s+(?:account|user)|user\s+menu|member\s+menu)\b/i
  const sourceUrl = location.href
  const domain = location.hostname.toLowerCase().replace(/\.$/, '')
  const expectedOriginMatches = location.origin === expectedOrigin

  if (!expectedOriginMatches) {
    return {
      sourceUrl,
      domain,
      expectedOriginMatches,
      pageContext: 'origin-mismatch',
      pageTypeMarker: null,
      reason: 'The active page origin changed before eligibility could be checked.',
    }
  }

  if (
    privateRoutePattern.test(location.pathname) ||
    privateRoutePattern.test(location.hash.slice(1))
  ) {
    return {
      sourceUrl,
      domain,
      expectedOriginMatches,
      pageContext: 'private-or-authenticated',
      pageTypeMarker: null,
      reason: 'The current URL resembles an account or authentication route.',
    }
  }

  if (!page.body) {
    return {
      sourceUrl,
      domain,
      expectedOriginMatches,
      pageContext: 'unreadable',
      pageTypeMarker: null,
      reason: 'The page has no readable document body.',
    }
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
    return {
      sourceUrl,
      domain,
      expectedOriginMatches,
      pageContext: 'private-or-authenticated',
      pageTypeMarker: null,
      reason:
        'Visible authentication or account controls indicate a private or restricted context.',
    }
  }

  const pageTypeMarker =
    page.querySelector<HTMLMetaElement>(
      'meta[name="leadscope-page-type"]',
    )?.content?.trim() || null
  const pageContext: PageContextStatus =
    pageTypeMarker === null || pageTypeMarker === 'general-page'
      ? 'public-candidate'
      : 'unsupported-page-type'

  return {
    sourceUrl,
    domain,
    expectedOriginMatches,
    pageContext,
    pageTypeMarker,
    reason:
      pageContext === 'unsupported-page-type'
        ? 'The page declares a type that has no reviewed generic adapter.'
        : null,
  }
}
