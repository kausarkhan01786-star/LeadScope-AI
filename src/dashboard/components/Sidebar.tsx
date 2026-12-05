import { Bookmark, LayoutDashboard, Settings2 } from 'lucide-react'
import { Brand } from '../../shared/components/Brand'

export type DashboardPage = 'overview' | 'leads' | 'settings'

interface SidebarProps {
  activePage: DashboardPage
  isMobileOpen: boolean
  savedLeadCount: number
  onNavigate: (page: DashboardPage) => void
}

const navigationItems = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'leads', label: 'Saved Leads', icon: Bookmark },
  { id: 'settings', label: 'Settings', icon: Settings2 },
] as const satisfies ReadonlyArray<{
  id: DashboardPage
  label: string
  icon: typeof LayoutDashboard
}>

export function Sidebar({ activePage, isMobileOpen, savedLeadCount, onNavigate }: SidebarProps) {
  return (
    <aside className={`sidebar ${isMobileOpen ? 'sidebar-open' : ''}`} aria-label="Main navigation">
      <div className="sidebar-brand">
        <Brand />
      </div>
      <div className="sidebar-section-label">WORKSPACE</div>
      <nav className="sidebar-nav">
        {navigationItems.map(({ id, label, icon: Icon }) => (
          <button
            className={`nav-item ${activePage === id ? 'nav-item-active' : ''}`}
            type="button"
            key={id}
            aria-current={activePage === id ? 'page' : undefined}
            onClick={() => onNavigate(id)}
          >
            <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
            <span>{label}</span>
            {id === 'leads' && <span className="nav-count">{savedLeadCount}</span>}
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-local-icon" aria-hidden="true">
          <span />
        </div>
        <div>
          <strong>Local database</strong>
          <span>Saved leads only</span>
        </div>
      </div>
    </aside>
  )
}
