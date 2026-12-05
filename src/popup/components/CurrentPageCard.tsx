import { useEffect, useState } from 'react'
import { Globe2, LoaderCircle } from 'lucide-react'

type PageState =
  | { kind: 'loading' }
  | { kind: 'ready'; title: string; hostname: string; url: string }
  | { kind: 'unavailable'; message: string }

export function CurrentPageCard() {
  const [page, setPage] = useState<PageState>({ kind: 'loading' })

  useEffect(() => {
    let isMounted = true

    async function readActiveTab() {
      if (typeof chrome === 'undefined' || !chrome.tabs) {
        setPage({
          kind: 'unavailable',
          message: 'Open the extension popup on a website to view its page context.',
        })
        return
      }

      try {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
        if (!tab?.url) {
          if (isMounted) {
            setPage({ kind: 'unavailable', message: 'Page details are not available in this tab.' })
          }
          return
        }

        const url = new URL(tab.url)
        if (url.protocol !== 'http:' && url.protocol !== 'https:') {
          if (isMounted) {
            setPage({ kind: 'unavailable', message: 'Chrome does not share page details for this tab.' })
          }
          return
        }

        if (isMounted) {
          setPage({
            kind: 'ready',
            title: tab.title?.trim() || 'Website',
            hostname: url.hostname,
            url: tab.url,
          })
        }
      } catch {
        if (isMounted) {
          setPage({
            kind: 'unavailable',
            message: 'Unable to read this tab. Try opening a regular website.',
          })
        }
      }
    }

    void readActiveTab()
    return () => {
      isMounted = false
    }
  }, [])

  return (
    <section className="current-page-card" aria-labelledby="current-page-title">
      <div className="current-page-icon" aria-hidden="true">
        {page.kind === 'loading'
          ? <LoaderCircle className="spin" size={18} />
          : <Globe2 size={18} />}
      </div>
      <div className="current-page-copy">
        <span className="eyebrow" id="current-page-title">CURRENT WEBSITE</span>
        {page.kind === 'loading' && <p className="muted-copy">Checking active tab…</p>}
        {page.kind === 'ready' && (
          <>
            <strong className="current-page-host">{page.hostname}</strong>
            <span className="current-page-title">{page.title}</span>
            <span className="current-page-url" title={page.url}>{page.url}</span>
          </>
        )}
        {page.kind === 'unavailable' && <p className="muted-copy">{page.message}</p>}
      </div>
      {page.kind === 'ready' && <span className="connection-dot" aria-label="Website context available" />}
    </section>
  )
}
