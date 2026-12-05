import { useEffect, useState } from 'react'
import { leadDatabase } from '../data/lead-database'
import { LeadRepository } from '../data/repositories/lead-repository'
import { downloadSavedLeadsCsv } from '../leads/lead-csv'
import type { LeadRecord, SavedLead } from '../leads/types'
import { Sidebar, type DashboardPage } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import { LeadsPage } from './pages/LeadsPage'
import { OverviewPage } from './pages/OverviewPage'
import { SettingsPage, type ThemePreference } from './pages/SettingsPage'

const leadRepository = new LeadRepository(leadDatabase)

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected local database error occurred.'
}

export function DashboardApp() {
  const [activePage, setActivePage] = useState<DashboardPage>('overview')
  const [searchQuery, setSearchQuery] = useState('')
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)
  const [theme, setTheme] = useState<ThemePreference>('system')
  const [savedLeads, setSavedLeads] = useState<SavedLead[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [busyLeadId, setBusyLeadId] = useState<string | null>(null)
  const [busyAction, setBusyAction] = useState<'update' | 'delete' | null>(null)
  const [loadGeneration, setLoadGeneration] = useState(0)
  const [databaseError, setDatabaseError] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    let active = true
    setIsLoading(true)
    void leadRepository.listSavedLeads()
      .then((leads) => {
        if (active) {
          setSavedLeads(leads)
          setDatabaseError(null)
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setSavedLeads([])
          setDatabaseError(`Could not load saved leads: ${errorMessage(error)}`)
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [loadGeneration])

  function navigate(page: DashboardPage) {
    setActivePage(page)
    setIsMobileNavOpen(false)
  }

  async function handleUpdate(leadId: string, lead: LeadRecord): Promise<boolean> {
    setBusyLeadId(leadId)
    setBusyAction('update')
    setDatabaseError(null)
    setNotice('')
    try {
      await leadRepository.updateSavedLead(leadId, lead)
      setNotice('Saved lead details were updated.')
      setLoadGeneration((current) => current + 1)
      return true
    } catch (error) {
      setDatabaseError(`Could not update saved lead: ${errorMessage(error)}`)
      return false
    } finally {
      setBusyLeadId(null)
      setBusyAction(null)
    }
  }

  async function handleDelete(leadId: string) {
    setBusyLeadId(leadId)
    setBusyAction('delete')
    setDatabaseError(null)
    setNotice('')
    try {
      const deleted = await leadRepository.deleteSavedLead(leadId)
      if (deleted) {
        setNotice('Saved lead was removed.')
        setLoadGeneration((current) => current + 1)
      }
    } catch (error) {
      setDatabaseError(`Could not remove saved lead: ${errorMessage(error)}`)
    } finally {
      setBusyLeadId(null)
      setBusyAction(null)
    }
  }

  function handleExport(leads: readonly SavedLead[]) {
    setDatabaseError(null)
    setNotice('')
    try {
      downloadSavedLeadsCsv(leads)
      setNotice(`Exported ${leads.length} saved lead${leads.length === 1 ? '' : 's'} to CSV.`)
    } catch (error) {
      setDatabaseError(`Could not export saved leads: ${errorMessage(error)}`)
    }
  }

  return (
    <div className="dashboard-app flex min-h-screen font-sans">
      {isMobileNavOpen && (
        <button
          className="mobile-nav-backdrop"
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setIsMobileNavOpen(false)}
        />
      )}
      <Sidebar
        activePage={activePage}
        isMobileOpen={isMobileNavOpen}
        savedLeadCount={savedLeads.length}
        onNavigate={navigate}
      />
      <div className="dashboard-main">
        <Topbar
          page={activePage}
          searchQuery={searchQuery}
          isMobileOpen={isMobileNavOpen}
          onSearchChange={setSearchQuery}
          onMenuClick={() => setIsMobileNavOpen((isOpen) => !isOpen)}
        />
        <main id="dashboard-main-content">
          {databaseError && <p className="persistence-message persistence-error dashboard-message" role="alert">{databaseError}</p>}
          {notice && <p className="persistence-message dashboard-message" role="status">{notice}</p>}
          {isLoading
            ? <div className="database-loading" role="status">Loading saved leads…</div>
            : activePage === 'overview'
              ? <OverviewPage leads={savedLeads} searchQuery={searchQuery} onNavigate={navigate} />
              : activePage === 'leads'
                ? (
                  <LeadsPage
                    leads={savedLeads}
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                    busyLeadId={busyLeadId}
                    busyAction={busyAction}
                    onUpdate={handleUpdate}
                    onDelete={(leadId) => void handleDelete(leadId)}
                    onExport={handleExport}
                  />
                )
                : <SettingsPage theme={theme} onThemeChange={setTheme} />}
        </main>
        <footer className="dashboard-footer">
          <span>LeadScope AI</span>
          <span>Local IndexedDB · Saved leads only</span>
        </footer>
      </div>
    </div>
  )
}
