import { useEffect, useState } from 'react'
import { demoLeads } from '../shared/demo-data'
import { Sidebar, type DashboardPage } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import { LeadsPage } from './pages/LeadsPage'
import { OverviewPage } from './pages/OverviewPage'
import { SavedLeadsPage } from './pages/SavedLeadsPage'
import { SettingsPage, type ThemePreference } from './pages/SettingsPage'

export function DashboardApp() {
  const [activePage, setActivePage] = useState<DashboardPage>('overview')
  const [searchQuery, setSearchQuery] = useState('')
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)
  const [theme, setTheme] = useState<ThemePreference>('system')
  const [savedIds, setSavedIds] = useState<Set<string>>(
    () => new Set(demoLeads.filter((lead) => lead.saved).map((lead) => lead.id)),
  )

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  function navigate(page: DashboardPage) {
    setActivePage(page)
    setIsMobileNavOpen(false)
  }

  function toggleSaved(leadId: string) {
    setSavedIds((current) => {
      const next = new Set(current)
      if (next.has(leadId)) {
        next.delete(leadId)
      } else {
        next.add(leadId)
      }
      return next
    })
  }

  function renderPage() {
    switch (activePage) {
      case 'overview':
        return (
          <OverviewPage
            leads={demoLeads}
            savedIds={savedIds}
            searchQuery={searchQuery}
            onToggleSaved={toggleSaved}
            onNavigate={navigate}
          />
        )
      case 'leads':
        return (
          <LeadsPage
            leads={demoLeads}
            savedIds={savedIds}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onToggleSaved={toggleSaved}
          />
        )
      case 'saved':
        return (
          <SavedLeadsPage
            leads={demoLeads}
            savedIds={savedIds}
            searchQuery={searchQuery}
            onToggleSaved={toggleSaved}
          />
        )
      case 'settings':
        return <SettingsPage theme={theme} onThemeChange={setTheme} />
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
        <main id="dashboard-main-content">{renderPage()}</main>
        <footer className="dashboard-footer">
          <span>LeadScope AI</span>
          <span>Local-first preview · Demo data only</span>
        </footer>
      </div>
    </div>
  )
}
