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

function capabilityLabel(capability: string): string {
  switch (capability) {
    case 'page-eligibility':
      return 'Page eligibility check'
    case 'page-metadata':
      return 'Page metadata'
    case 'visible-page-information':
      return 'Visible page information'
    case 'structured-data-discovery':
      return 'Business structured data'
    case 'public-business-contacts':
      return 'Public business contacts'
    case 'social-links':
      return 'Public social links'
    default:
      return capability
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
        Manual and read-only.         Manual scans discover approved metadata, visible information, public business contacts, and business-related structured data.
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
            <div><dt>Page title</dt><dd>{scanResult.pageTitle ?? 'Unavailable'}</dd></div>
            <div><dt>Current page URL</dt><dd>{scanResult.sourceUrl ?? 'Unavailable'}</dd></div>
            <div><dt>Domain</dt><dd>{scanResult.domain ?? 'Unavailable'}</dd></div>
            <div><dt>Page type</dt><dd>{scanResult.pageType ?? 'Not identified'}</dd></div>
            <div><dt>Policy</dt><dd>{scanResult.policy.status}</dd></div>
            <div><dt>Adapter</dt><dd>{scanResult.provenance.adapterId ?? 'None'}</dd></div>
            <div><dt>Scan time</dt><dd>{scanResult.provenance.scannedAt}</dd></div>
          </dl>
          <p className="scan-policy-reason">{scanResult.policy.reason}</p>
          <div className="scan-capabilities">
            <strong>Supported capabilities</strong>
            {scanResult.supportedCapabilities.length > 0
              ? (
                <ul>
                  {scanResult.supportedCapabilities.map((capability) => (
                    <li key={capability}>{capabilityLabel(capability)}</li>
                  ))}
                </ul>
              )
              : <p>None for this page.</p>}
          </div>
          <div className="scan-observed-fields">
            <strong>Discovered metadata</strong>
            {scanResult.extractedFields.length > 0
              ? (
                <ul>
                  {scanResult.extractedFields.map((field, index) => (
                    <li key={`${field.name}-${index}`}>
                      <span>{field.name}</span>
                      <p>{field.value}</p>
                      <small>
                        {field.sourceType} · {field.sourceLocation} · {field.evidenceReference} · {Math.round(field.confidence * 100)}% confidence
                      </small>
                    </li>
                  ))}
                </ul>
              )
              : <p>No page metadata was discovered.</p>}
          </div>
          {scanResult.discovery && (
            <>
              <div className="scan-observed-fields">
                <strong>Structured business information</strong>
                {scanResult.discovery.structuredBusinessFields.length > 0
                  ? (
                    <ul>
                      {scanResult.discovery.structuredBusinessFields.map((field, index) => (
                        <li key={`${field.type}-${field.normalizedValue}-${index}`}>
                          <span>{field.type}</span>
                          <p>{field.value}</p>
                          <small>
                            {field.sourceType} · {field.sourceLocation} · {field.evidenceReference} · {Math.round(field.confidence * 100)}% confidence
                          </small>
                        </li>
                      ))}
                    </ul>
                  )
                  : <p>No supported structured business fields were found.</p>}
                <small>Structured data: {scanResult.discovery.structuredDataStatus}</small>
              </div>
              <ContactExtractionPanel
                result={scanResult.discovery.contacts}
                sourceUrl={scanResult.discovery.sourceUrl}
                extractedAt={scanResult.discovery.discoveredAt}
              />
            </>
          )}
          <p className="scan-data-boundary">
            Public page data is not independently verified. Marketplace extraction remains disabled.
          </p>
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
