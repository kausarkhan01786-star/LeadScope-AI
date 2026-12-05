import {
  Bookmark,
  LayoutDashboard,
  Settings2,
  UsersRound,
} from 'lucide-react'
import { Brand } from '../../shared/components/Brand'

export type DashboardPage = 'overview' | 'leads' | 'saved' | 'settings'

interface SidebarProps {
  activePage: DashboardPage
  isMobileOpen: boolean
  onNavigate: (page: DashboardPage) => void
}

const navigationItems = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'leads', label: 'All Leads', icon: UsersRound },
  { id: 'saved', label: 'Saved Leads', icon: Bookmark },
  { id: 'settings', label: 'Settings', icon: Settings2 },
] as const satisfies ReadonlyArray<{
  id: DashboardPage
  label: string
  icon: typeof LayoutDashboard
}>

export function Sidebar({ activePage, isMobileOpen, onNavigate }: SidebarProps) {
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
            {id === 'leads' && <span className="nav-count">05</span>}
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-local-icon" aria-hidden="true">
          <span />
        </div>
        <div>
          <strong>Local preview</strong>
          <span>Demo data only</span>
        </div>
      </div>
    </aside>
  )
}
