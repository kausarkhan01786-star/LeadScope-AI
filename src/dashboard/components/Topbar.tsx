import { Menu, Search, UserRound } from 'lucide-react'
import type { DashboardPage } from './Sidebar'

interface TopbarProps {
  page: DashboardPage
  searchQuery: string
  isMobileOpen: boolean
  onSearchChange: (value: string) => void
  onMenuClick: () => void
}

const pageTitles: Record<DashboardPage, string> = {
  overview: 'Overview',
  leads: 'Saved Leads',
  settings: 'Settings',
}

export function Topbar({
  page,
  searchQuery,
  isMobileOpen,
  onSearchChange,
  onMenuClick,
}: TopbarProps) {
  return (
    <header className="topbar">
      <div className="topbar-title-group">
        <button
          className="icon-button mobile-menu-button"
          type="button"
          aria-label={isMobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={isMobileOpen}
          onClick={onMenuClick}
        >
          <Menu size={19} aria-hidden="true" />
        </button>
        <div>
          <span className="topbar-eyebrow">LEADSCOPE WORKSPACE</span>
          <h1>{pageTitles[page]}</h1>
        </div>
      </div>
      <div className="topbar-actions">
        {page !== 'settings' && (
          <label className="global-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search saved leads"
              aria-label="Search saved leads"
            />
          </label>
        )}
        <div className="workspace-profile" aria-label="Local workspace">
          <span className="profile-avatar" aria-hidden="true"><UserRound size={17} /></span>
          <span className="profile-name">Local workspace</span>
        </div>
      </div>
    </header>
  )
}
