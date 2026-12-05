import {
  ArrowRight,
  Bookmark,
  BriefcaseBusiness,
  Flame,
  Plus,
  Sparkles,
  UsersRound,
} from 'lucide-react'
import { LeadTable } from '../../shared/components/LeadTable'
import { MetricCard } from '../../shared/components/MetricCard'
import type { DemoLead } from '../../shared/demo-data'
import { isHighPotential, isNewThisWeek } from '../../shared/demo-data'
import { EmptyState } from '../../shared/ui/EmptyState'
import type { DashboardPage } from '../components/Sidebar'

interface OverviewPageProps {
  leads: DemoLead[]
  savedIds: ReadonlySet<string>
  searchQuery: string
  onToggleSaved: (leadId: string) => void
  onNavigate: (page: DashboardPage) => void
}

const activity = [
  { label: 'Mon', height: 34 },
  { label: 'Tue', height: 58 },
  { label: 'Wed', height: 43 },
  { label: 'Thu', height: 76 },
  { label: 'Fri', height: 52 },
  { label: 'Sat', height: 88 },
  { label: 'Sun', height: 66 },
]

export function OverviewPage({
  leads,
  savedIds,
  searchQuery,
  onToggleSaved,
  onNavigate,
}: OverviewPageProps) {
  const query = searchQuery.trim().toLowerCase()
  const recentLeads = leads
    .filter((lead) => `${lead.name} ${lead.role} ${lead.company}`.toLowerCase().includes(query))
    .slice(0, 4)

  return (
    <div className="page-content">
      <section className="welcome-row">
        <div>
          <div className="welcome-kicker"><Sparkles size={14} aria-hidden="true" /> YOUR LEAD WORKSPACE</div>
          <h2>A clearer view of your opportunities.</h2>
          <p>Explore the LeadScope experience with sample records. Nothing here is a real lead.</p>
        </div>
        <button className="button-secondary" type="button" onClick={() => onNavigate('leads')}>
          <Plus size={16} aria-hidden="true" /> Browse demo leads
        </button>
      </section>

      <div className="demo-banner" role="note">
        <span className="demo-banner-icon" aria-hidden="true"><Sparkles size={16} /></span>
        <span><strong>Preview workspace</strong> — all names, companies, scores, and activity below are illustrative demo data.</span>
      </div>

      <section className="metric-grid" aria-label="Demo lead metrics">
        <MetricCard label="Total Leads" value={leads.length} detail="Sample records" icon={UsersRound} tone="violet" />
        <MetricCard label="High Potential" value={leads.filter(isHighPotential).length} detail="Illustrative scores" icon={Flame} tone="amber" />
        <MetricCard label="New This Week" value={leads.filter(isNewThisWeek).length} detail="Demo activity" icon={Sparkles} tone="blue" />
        <MetricCard label="Saved Leads" value={savedIds.size} detail="Saved in this preview" icon={Bookmark} tone="green" />
      </section>

      <section className="overview-grid">
        <article className="panel activity-panel">
          <div className="panel-heading">
            <div>
              <h3>Lead activity</h3>
              <p>Illustrative weekly activity</p>
            </div>
            <span className="chart-period">LAST 7 DAYS <span aria-hidden="true">⌄</span></span>
          </div>
          <div className="chart-summary">
            <strong>12</strong>
            <span><span className="positive-change">+18%</span> <span>demo trend</span></span>
          </div>
          <div className="activity-chart" role="img" aria-label="Illustrative demo activity chart for the last seven days">
            {activity.map(({ label, height }) => (
              <div className="chart-column" key={label}>
                <div className="chart-track">
                  <span className="chart-bar" style={{ height: `${height}%` }} />
                </div>
                <span className="chart-day">{label}</span>
              </div>
            ))}
          </div>
        </article>

        <article className="panel quick-actions-panel">
          <div className="panel-heading">
            <div>
              <h3>Quick actions</h3>
              <p>Explore the demo workspace</p>
            </div>
            <span className="quick-icon" aria-hidden="true"><BriefcaseBusiness size={17} /></span>
          </div>
          <button className="quick-action" type="button" onClick={() => onNavigate('leads')}>
            <span className="quick-action-icon quick-action-violet"><UsersRound size={17} /></span>
            <span><strong>Browse all leads</strong><small>Explore 5 sample profiles</small></span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
          <button className="quick-action" type="button" onClick={() => onNavigate('saved')}>
            <span className="quick-action-icon quick-action-green"><Bookmark size={17} /></span>
            <span><strong>View saved leads</strong><small>Review your demo shortlist</small></span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </article>
      </section>

      <section className="panel recent-panel">
        <div className="panel-heading">
          <div>
            <h3>Recent leads</h3>
            <p>Sample records added to your preview workspace</p>
          </div>
          <button className="text-button" type="button" onClick={() => onNavigate('leads')}>
            View all <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
        {recentLeads.length > 0
          ? <LeadTable leads={recentLeads} savedIds={savedIds} onToggleSaved={onToggleSaved} />
          : <EmptyState icon={UsersRound} title="No demo matches" description="Try another search to find a sample profile." />}
        <div className="table-footnote">All entries are fictional examples for UI preview and are not verified contacts.</div>
      </section>
    </div>
  )
}
