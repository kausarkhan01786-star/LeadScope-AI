import type { ContactPageSnapshot } from '../contacts/types'
import type { PageType } from '../scanner/types'

export function readVisibleContactPage(
  expectedHostname: string,
  pageType: PageType,
  page: Document = document,
): ContactPageSnapshot {
  const domain = location.hostname.toLowerCase().replace(/\.$/, '')
  const sourceUrl = location.href
  const expectedHostMatches = domain === expectedHostname.toLowerCase().replace(/\.$/, '')

  if (!expectedHostMatches || !page.body) {
    return {
      pageTitle: null,
      sourceUrl,
      domain,
      expectedHostMatches: false,
      pageType,
      visibleText: '',
      headings: [],
      links: [],
    }
  }

  function isVisible(element: Element, requireLayout: boolean): boolean {
    let current: Element | null = element
    while (current) {
      const tagName = current.tagName.toLowerCase()
      if (current.hasAttribute('hidden')
        || current.getAttribute('aria-hidden')?.toLowerCase() === 'true'
        || tagName === 'script'
        || tagName === 'style'
        || tagName === 'template'
        || tagName === 'noscript'
        || tagName === 'textarea') {
        return false
      }

      const computed = page.defaultView?.getComputedStyle(current)
      if (computed && (computed.display === 'none'
        || computed.visibility === 'hidden'
        || computed.visibility === 'collapse'
        || computed.opacity === '0'
        || computed.contentVisibility === 'hidden')) {
        return false
      }
      current = current.parentElement
    }

    return !requireLayout || element.getClientRects().length > 0
  }

  const textParts: string[] = []
  const walker = page.createTreeWalker(page.body, 4)
  let node = walker.nextNode()
  while (node) {
    const parent = node.parentElement
    if (parent && isVisible(parent, false)) {
      const text = node.nodeValue?.replace(/\s+/g, ' ').trim()
      if (text) {
        textParts.push(text)
      }
    }
    node = walker.nextNode()
  }

  const headings = Array.from(page.querySelectorAll<HTMLElement>('h1, h2'))
    .filter((heading) => isVisible(heading, true))
    .map((heading) => ({
      level: heading.tagName.toLowerCase() === 'h1' ? 1 as const : 2 as const,
      text: heading.innerText.trim().replace(/\s+/g, ' '),
    }))
    .filter((heading) => heading.text.length > 0)

  const links = Array.from(page.querySelectorAll<HTMLAnchorElement>('a[href]'))
    .filter((anchor) => isVisible(anchor, true))
    .map((anchor) => ({
      href: anchor.href,
      text: anchor.innerText.trim().replace(/\s+/g, ' '),
    }))
    .filter((link) => link.href.length > 0)

  return {
    pageTitle: page.title.trim() || null,
    sourceUrl,
    domain,
    expectedHostMatches: true,
    pageType,
    visibleText: textParts.join(' ').replace(/\s+/g, ' ').trim(),
    headings,
    links,
  }
}
