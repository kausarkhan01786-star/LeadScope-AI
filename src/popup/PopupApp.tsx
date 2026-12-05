import { useEffect, useMemo, useState } from 'react'
import {
  ArrowUpRight,
  LoaderCircle,
  ScanLine,
  Sparkles,
} from 'lucide-react'
import { CurrentPageCard } from './components/CurrentPageCard'
import { LeadResultCard } from './components/LeadResultCard'
import { Brand } from '../shared/components/Brand'
import { scanActiveTab } from '../scanner/manual-scan-controller'
import { getLeadIdentityKey, LeadRepository } from '../data/repositories/lead-repository'
import { leadDatabase } from '../data/lead-database'
import type { LeadRecord } from '../leads/types'
import type { ScanResult } from '../scanner/types'

const leadRepository = new LeadRepository(leadDatabase)

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected local database error occurred.'
}

function scanStatusLabel(result: ScanResult): string {
  switch (result.scanStatus) {
    case 'completed':
      return 'Scan completed · limited'
    case 'review-required':
      return 'Review required'
    case 'blocked':
      return 'Website not approved'
    case 'permission-required':
      return 'Permission required'
    case 'failed':
      return 'Scan failed'
  }
}

export function PopupApp() {
  const [scanResult, setScanResult] = useState<ScanResult | null>(null)
  const [isScanning, setIsScanning] = useState(false)
  const [leadSearch, setLeadSearch] = useState('')
  const [leadCategory, setLeadCategory] = useState('all')
  const [leadSort, setLeadSort] = useState('score')
  const [savedLeadCount, setSavedLeadCount] = useState(0)
  const [savedLeadKeys, setSavedLeadKeys] = useState<ReadonlySet<string>>(() => new Set())
  const [savingLeadKey, setSavingLeadKey] = useState<string | null>(null)
  const [removingLeadKey, setRemovingLeadKey] = useState<string | null>(null)
  const [persistenceError, setPersistenceError] = useState<string | null>(null)
  const [persistenceNotice, setPersistenceNotice] = useState('')
  const leads = scanResult?.discovery?.leads ?? []

  useEffect(() => {
    let active = true
    void leadRepository.listSavedLeads()
      .then((savedLeads) => {
        if (active) {
          setSavedLeadCount(savedLeads.length)
          setSavedLeadKeys(new Set(savedLeads.map((lead) => lead.dedupeKey)))
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setPersistenceError(`Could not read saved leads: ${errorMessage(error)}`)
        }
      })
    return () => {
      active = false
    }
  }, [])
  const filteredLeads = useMemo(() => {
    const query = leadSearch.trim().toLowerCase()
    const filtered = leads.filter((lead) => {
      const matchesQuery = !query || [
        lead.name,
        lead.platform,
        lead.businessName,
        lead.requirement,
        lead.description,
        lead.industry,
        lead.budget,
        lead.location,
      ].filter(Boolean).join(' ').toLowerCase().includes(query)
      return matchesQuery && (leadCategory === 'all' || lead.category === leadCategory)
    })
    return filtered.sort((left, right) => {
      if (leadSort === 'name') return left.name.localeCompare(right.name)
      if (leadSort === 'confidence') return right.confidence - left.confidence
      return right.leadScore - left.leadScore
    })
  }, [leadCategory, leadSearch, leadSort, leads])

  async function handleManualScan() {
    setIsScanning(true)
    try {
      const result = await scanActiveTab()
      setScanResult(result)
    } finally {
      setIsScanning(false)
    }
  }

  async function handleSaveLead(lead: LeadRecord) {
    const identityKey = getLeadIdentityKey(lead)
    setSavingLeadKey(identityKey)
    setPersistenceError(null)
    setPersistenceNotice('')
    try {
      const result = await leadRepository.saveOrUpdate(lead)
      if (result.outcome === 'saved') {
        setSavedLeadCount((count) => count + 1)
      }
      setSavedLeadKeys((current) => new Set([...current, result.lead.dedupeKey]))
      setPersistenceNotice(result.outcome === 'saved'
        ? `${lead.name} was saved locally.`
        : `${lead.name} was updated with the latest scan evidence.`)
    } catch (error) {
      setPersistenceError(`Could not save ${lead.name}: ${errorMessage(error)}`)
    } finally {
      setSavingLeadKey(null)
    }
  }

  async function handleRemoveSavedLead(lead: LeadRecord) {
    const identityKey = getLeadIdentityKey(lead)
    setRemovingLeadKey(identityKey)
    setPersistenceError(null)
    setPersistenceNotice('')
    try {
      const savedLead = await leadRepository.findSavedLead(lead)
      if (!savedLead) {
        setSavedLeadKeys((current) => {
          const next = new Set(current)
          next.delete(identityKey)
          return next
        })
        return
      }
      await leadRepository.deleteSavedLead(savedLead.leadId)
      setSavedLeadCount((count) => Math.max(0, count - 1))
      setSavedLeadKeys((current) => {
        const next = new Set(current)
        next.delete(savedLead.dedupeKey)
        return next
      })
      setPersistenceNotice(`${lead.name} was removed from saved leads.`)
    } catch (error) {
      setPersistenceError(`Could not remove ${lead.name}: ${errorMessage(error)}`)
    } finally {
      setRemovingLeadKey(null)
    }
  }

  return (
    <main className="popup-shell mx-auto min-h-screen font-sans">
      <header className="popup-header">
        <Brand />
      </header>

      <CurrentPageCard />

      <button
        className="button-primary scan-button"
        type="button"
        onClick={() => void handleManualScan()}
        disabled={isScanning}
      >
        {isScanning
          ? <LoaderCircle className="spin" size={17} aria-hidden="true" />
          : <ScanLine size={17} aria-hidden="true" />}
          <span>{isScanning ? 'Scanning page…' : 'Scan Current Page'}</span>
        <span className="button-soon">MANUAL</span>
      </button>
      <div className="scan-status" data-status={isScanning
        ? 'scanning'
        : scanResult?.scanStatus ?? 'ready'}>
        <span className="scan-status-dot" aria-hidden="true" />
        <span>
          <strong>Scan status</strong> · {isScanning
            ? 'Scanning'
            : scanResult ? scanStatusLabel(scanResult) : 'Ready to scan'}
        </span>
        <span className="scan-status-label">
          {scanResult
            ? scanResult.policy.status.toUpperCase()
            : 'GENERIC · LIMITED'}
        </span>
      </div>
      <p className="scan-disclaimer">
        Manual and read-only. Finds independently linked business and opportunity cards; no automatic crawling or marketplace extraction.
      </p>
      {persistenceError && <p className="persistence-message persistence-error" role="alert">{persistenceError}</p>}
      {persistenceNotice && <p className="persistence-message" role="status">{persistenceNotice}</p>}
      {scanResult && (
        <section
          className={`scan-result-panel scan-result-${scanResult.scanStatus}`}
          aria-live="polite"
          aria-label="Manual scan result"
        >
          <div className="scan-result-heading">
            <Sparkles size={15} aria-hidden="true" />
            <p>
              {scanResult.scanStatus === 'completed'
                ? `${leads.length} lead${leads.length === 1 ? '' : 's'} discovered on this page.`
                : scanResult.message}
            </p>
          </div>
          <dl className="scan-result-details">
            <div><dt>Current page URL</dt><dd>{scanResult.sourceUrl ?? 'Unavailable'}</dd></div>
            <div><dt>Domain</dt><dd>{scanResult.domain ?? 'Unavailable'}</dd></div>
            <div><dt>Policy</dt><dd>{scanResult.policy.status}</dd></div>
            <div><dt>Scan time</dt><dd>{scanResult.provenance.scannedAt}</dd></div>
          </dl>
          <p className="scan-policy-reason">{scanResult.policy.reason}</p>
          {scanResult.scanStatus === 'completed' && (
            <section className="lead-results" aria-label="Discovered leads">
              <div className="lead-results-heading">
                <div>
                  <strong>Discovered leads</strong>
                  <span>{leads.length} distinct page item{leads.length === 1 ? '' : 's'}</span>
                </div>
                <span>RULE-BASED · NOT AI</span>
              </div>
              {leads.length > 0 ? (
                <>
                  <div className="popup-lead-filters">
                    <label>
                      <span>Search leads</span>
                      <input
                        type="search"
                        value={leadSearch}
                        onChange={(event) => setLeadSearch(event.target.value)}
                        placeholder="Name, need, location…"
                      />
                    </label>
                    <label>
                      <span>Category</span>
                      <select value={leadCategory} onChange={(event) => setLeadCategory(event.target.value)}>
                        <option value="all">All categories</option>
                        <option value="potential-website-client">Potential website client</option>
                        <option value="business-listing">Business listing</option>
                        <option value="buyer-request">Buyer request</option>
                        <option value="project-opportunity">Project opportunity</option>
                        <option value="job-opportunity">Job opportunity</option>
                      </select>
                    </label>
                    <label>
                      <span>Sort by</span>
                      <select value={leadSort} onChange={(event) => setLeadSort(event.target.value)}>
                        <option value="score">Score</option>
                        <option value="confidence">Evidence confidence</option>
                        <option value="name">Name</option>
                      </select>
                    </label>
                  </div>
                  {filteredLeads.length > 0
                    ? filteredLeads.map((lead: LeadRecord) => {
                      const identityKey = getLeadIdentityKey(lead)
                      const isSaved = savedLeadKeys.has(identityKey)
                      return (
                        <LeadResultCard
                          key={lead.leadId}
                          lead={lead}
                          isSaved={isSaved}
                          isSaving={savingLeadKey === identityKey}
                          isDeleting={removingLeadKey === identityKey}
                          isActionBusy={removingLeadKey === identityKey}
                          onSave={() => void handleSaveLead(lead)}
                          {...(isSaved
                            ? { onDelete: () => void handleRemoveSavedLead(lead) }
                            : {})}
                        />
                      )
                    })
                    : <p className="lead-empty-state">No discovered leads match these filters.</p>}
                </>
              ) : (
                <p className="lead-empty-state">
                  No eligible business or project cards were found. A whole website is never treated as a single lead.
                </p>
              )}
            </section>
          )}
          <p className="scan-data-boundary">
            Public page information is not independently verified. Scores are deterministic heuristics, not AI predictions. Scan results are temporary until you choose to save them.
          </p>
        </section>
      )}

      <footer className="popup-footer">
        <span>Temporary scan results · {savedLeadCount} saved locally</span>
        <a className="dashboard-link" href="../dashboard/index.html" target="_blank" rel="noreferrer">
          Open saved leads <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </footer>
    </main>
  )
}
