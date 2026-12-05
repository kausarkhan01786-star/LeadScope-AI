import { useState } from 'react'
import { Check, Download, Info, Laptop, LockKeyhole, Moon, Sun } from 'lucide-react'

export type ThemePreference = 'system' | 'light' | 'dark'

interface SettingsPageProps {
  theme: ThemePreference
  onThemeChange: (theme: ThemePreference) => void
}

const themeOptions: Array<{
  value: ThemePreference
  label: string
  description: string
  icon: typeof Laptop
}> = [
  { value: 'system', label: 'System', description: 'Match your device', icon: Laptop },
  { value: 'light', label: 'Light', description: 'Bright and clear', icon: Sun },
  { value: 'dark', label: 'Dark', description: 'Easy on the eyes', icon: Moon },
]

export function SettingsPage({ theme, onThemeChange }: SettingsPageProps) {
  const [exportMessage, setExportMessage] = useState('')

  return (
    <div className="page-content settings-content">
      <section className="page-intro-row">
        <div>
          <div className="page-kicker">PREFERENCES</div>
          <h2>Your preferences</h2>
          <p>Manage your local preview experience.</p>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <span className="settings-icon" aria-hidden="true"><Sun size={18} /></span>
          <div>
            <h3>Appearance</h3>
            <p>Choose how LeadScope looks on this device.</p>
          </div>
        </div>
        <fieldset className="theme-options">
          <legend className="sr-only">Appearance preference</legend>
          {themeOptions.map(({ value, label, description, icon: Icon }) => (
            <label className={`theme-option ${theme === value ? 'theme-option-active' : ''}`} key={value}>
              <input
                type="radio"
                name="theme"
                value={value}
                checked={theme === value}
                onChange={() => onThemeChange(value)}
              />
              <span className="theme-option-icon" aria-hidden="true"><Icon size={18} /></span>
              <span className="theme-option-copy">
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
              {theme === value && <Check className="theme-check" size={16} aria-hidden="true" />}
            </label>
          ))}
        </fieldset>
        <p className="settings-note">Your choice applies in this dashboard session only.</p>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <span className="settings-icon settings-icon-blue" aria-hidden="true"><LockKeyhole size={18} /></span>
          <div>
            <h3>Local data &amp; privacy</h3>
            <p>Designed to keep your workspace under your control.</p>
          </div>
        </div>
        <div className="privacy-list">
          <div><span className="privacy-dot" /><span><strong>Local-first by design</strong><small>No account or cloud service is connected.</small></span></div>
          <div><span className="privacy-dot" /><span><strong>Manual page discovery</strong><small>User-triggered scans read approved metadata, visible information, and business-related structured data.</small></span></div>
          <div><span className="privacy-dot" /><span><strong>Public business hints</strong><small>Eligible pages may return visible or structured contact details; marketplace extraction remains disabled.</small></span></div>
          <div><span className="privacy-dot" /><span><strong>Demo records only</strong><small>Displayed profiles are fictional interface examples.</small></span></div>
        </div>
      </section>

      <section className="settings-section settings-export">
        <div className="settings-section-heading">
          <span className="settings-icon settings-icon-green" aria-hidden="true"><Download size={18} /></span>
          <div>
            <h3>Export settings</h3>
            <p>CSV export will be available in a later milestone.</p>
          </div>
        </div>
        <button
          className="button-secondary"
          type="button"
          onClick={() => setExportMessage('Export is not available in this preview. No file was created.')}
        >
          <Download size={16} aria-hidden="true" /> Export options
        </button>
        {exportMessage && <p className="inline-notice settings-notice" role="status">{exportMessage}</p>}
      </section>

      <section className="settings-section about-section">
        <div className="settings-section-heading">
          <span className="settings-icon settings-icon-violet" aria-hidden="true"><Info size={18} /></span>
          <div>
            <h3>About LeadScope AI</h3>
            <p>AI-Powered Client Intelligence</p>
          </div>
        </div>
        <div className="about-meta"><span>Version</span><strong>0.1.0 · Phase 3B preview</strong></div>
      </section>
    </div>
  )
}
