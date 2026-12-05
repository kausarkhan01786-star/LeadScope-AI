import { useState } from 'react'
import {
  ArrowUpRight,
  Clock3,
  Flame,
  LoaderCircle,
  ScanLine,
  Sparkles,
  UsersRound,
} from 'lucide-react'
import { CurrentPageCard } from './components/CurrentPageCard'
import { ContactExtractionPanel } from './components/ContactExtractionPanel'
import { Brand, DemoBadge } from '../shared/components/Brand'
import { MetricCard } from '../shared/components/MetricCard'
import { demoLeads, isHighPotential, isNewThisWeek } from '../shared/demo-data'
import { scanActiveTab } from '../scanner/manual-scan-controller'
import type { ScanResult } from '../scanner/types'

function scanStatusLabel(result: ScanResult): string {
  switch (result.scanStatus) {
    case 'completed':
      return result.contacts.status === 'extracted'
        ? 'Completed · contacts extracted'
        : 'Completed · metadata only'
    case 'requires-authorization':
      return 'Requires authorization'
    case 'restricted':
      return 'Restricted'
    case 'unsupported':
      return 'Unsupported'
    case 'permission-required':
      return 'Permission required'
    case 'failed':
      return 'Failed'
  }
}

export function PopupApp() {
  const [scanResult, setScanResult] = useState<ScanResult | null>(null)
  const [isScanning, setIsScanning] = useState(false)
  const recentLeads = demoLeads.slice(0, 3)

  async function handleManualScan() {
    setIsScanning(true)
    try {
      const result = await scanActiveTab()
      setScanResult(result)
    } finally {
      setIsScanning(false)
    }
  }

  return (
    <main className="popup-shell mx-auto min-h-screen font-sans">
      <header className="popup-header">
        <Brand />
        <DemoBadge />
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
        <span>{isScanning ? 'Checking page policy…' : 'Scan Current Page'}</span>
        <span className="button-soon">MANUAL</span>
      </button>
      <div className="scan-status" data-status={scanResult?.scanStatus ?? 'idle'}>
        <span className="scan-status-dot" aria-hidden="true" />
        <span>
          <strong>Scan status</strong> · {scanResult ? scanStatusLabel(scanResult) : 'Not scanned'}
        </span>
        <span className="scan-status-label">
          {scanResult ? scanResult.provenance.supportStatus : 'TEST DOMAINS ONLY'}
        </span>
      </div>
      <p className="scan-disclaimer">
        Manual and read-only. Contact extraction is fixture-tested only; no real website is approved.
      </p>
      {scanResult && (
        <section
          className={`scan-result-panel scan-result-${scanResult.scanStatus}`}
          aria-live="polite"
          aria-label="Manual scan result"
        >
          <div className="scan-result-heading">
            <Sparkles size={15} aria-hidden="true" />
            <p>{scanResult.message}</p>
          </div>
          <dl className="scan-result-details">
            <div><dt>Page</dt><dd>{scanResult.pageTitle ?? 'Unavailable'}</dd></div>
            <div><dt>Source</dt><dd>{scanResult.sourceUrl ?? 'Unavailable'}</dd></div>
            <div><dt>Domain</dt><dd>{scanResult.domain ?? 'Unavailable'}</dd></div>
            <div><dt>Page type</dt><dd>{scanResult.pageType ?? 'Not identified'}</dd></div>
            <div><dt>Extracted fields</dt><dd>{scanResult.extractedFields.length}</dd></div>
            <div><dt>Adapter</dt><dd>{scanResult.provenance.adapterId ?? 'None'}</dd></div>
          </dl>
          <ContactExtractionPanel
            result={scanResult.contacts}
            sourceUrl={scanResult.sourceUrl}
          />
        </section>
      )}

      <section className="popup-metrics" aria-label="Demo lead summary">
        <MetricCard
          label="Total Leads"
          value={demoLeads.length}
          detail="Demo records"
          icon={UsersRound}
          tone="violet"
        />
        <MetricCard
          label="High Potential"
          value={demoLeads.filter(isHighPotential).length}
          detail="Demo scores"
          icon={Flame}
          tone="amber"
        />
        <MetricCard
          label="New Leads"
          value={demoLeads.filter(isNewThisWeek).length}
          detail="This week · demo"
          icon={Sparkles}
          tone="green"
        />
      </section>

      <section className="popup-recent" aria-labelledby="popup-recent-title">
        <div className="section-heading-row">
          <div>
            <h2 id="popup-recent-title">Recent leads</h2>
            <p>Examples for interface preview</p>
          </div>
          <span className="demo-caption"><Clock3 size={13} aria-hidden="true" /> DEMO</span>
        </div>
        <ul className="popup-lead-list">
          {recentLeads.map((lead) => (
            <li className="popup-lead" key={lead.id}>
              <span className="person-avatar" aria-hidden="true">
                {lead.name.split(' ').map((part) => part[0]).join('')}
              </span>
              <span className="popup-lead-copy">
                <strong>{lead.name}</strong>
                <small>{lead.role} · {lead.company}</small>
              </span>
              <span className={`score-pill ${lead.score >= 80 ? 'score-high' : 'score-medium'}`}>
                {lead.score}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <footer className="popup-footer">
        <span>Preview data only · Not verified contacts</span>
        <a className="dashboard-link" href="../dashboard/index.html" target="_blank" rel="noreferrer">
          Open dashboard <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </footer>
    </main>
  )
}
