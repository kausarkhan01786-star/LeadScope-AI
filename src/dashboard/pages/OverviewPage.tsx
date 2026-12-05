import {
  ArrowRight,
  Bookmark,
  BriefcaseBusiness,
  ContactRound,
  Flame,
  Sparkles,
} from 'lucide-react'
import { MetricCard } from '../../shared/components/MetricCard'
import { EmptyState } from '../../shared/ui/EmptyState'
import type { DashboardPage } from '../components/Sidebar'
import type { SavedLead } from '../../leads/types'

interface OverviewPageProps {
  leads: SavedLead[]
  searchQuery: string
  onNavigate: (page: DashboardPage) => void
}

function hasPublicContact(lead: SavedLead): boolean {
  return lead.publicEmails.length > 0
    || lead.publicPhones.length > 0
    || Boolean(lead.publicWhatsApp)
    || lead.publicSocialProfiles.length > 0
}

export function OverviewPage({ leads, searchQuery, onNavigate }: OverviewPageProps) {
  const query = searchQuery.trim().toLowerCase()
  const recentLeads = leads
    .filter((lead) => `${lead.name} ${lead.businessName ?? ''} ${lead.requirement ?? ''}`
      .toLowerCase().includes(query))
    .slice(0, 4)

  return (
    <div className="page-content">
      <section className="welcome-row">
        <div>
          <div className="welcome-kicker"><Sparkles size={14} aria-hidden="true" /> YOUR LOCAL LEAD WORKSPACE</div>
          <h2>Manage the opportunities you chose to save.</h2>
          <p>Only manually discovered records that you save are counted here.</p>
        </div>
        <button className="button-secondary" type="button" onClick={() => onNavigate('leads')}>
          <Bookmark size={15} aria-hidden="true" /> View saved leads
        </button>
      </section>

      <section className="metric-grid" aria-label="Saved lead metrics">
        <MetricCard label="Saved leads" value={leads.length} detail="Stored locally" icon={Bookmark} tone="violet" />
        <MetricCard label="Potential clients" value={leads.filter((lead) => lead.category === 'potential-website-client').length} detail="Rule-classified" icon={BriefcaseBusiness} tone="blue" />
        <MetricCard label="High rule score" value={leads.filter((lead) => lead.leadScore >= 80).length} detail="Score of 80 or above" icon={Flame} tone="amber" />
        <MetricCard label="Public contacts" value={leads.filter(hasPublicContact).length} detail="At least one available" icon={ContactRound} tone="green" />
      </section>

      <section className="panel recent-panel saved-recent-panel">
        <div className="panel-heading">
          <div>
            <h3>Recently saved</h3>
            <p>Records you chose to save in this browser</p>
          </div>
          <button className="text-button" type="button" onClick={() => onNavigate('leads')}>
            Open saved leads <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
        {recentLeads.length > 0
          ? (
            <ul className="recent-saved-list">
              {recentLeads.map((lead) => (
                <li key={lead.leadId}>
                  <span className="recent-saved-avatar" aria-hidden="true">
                    {lead.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="recent-saved-copy">
                    <strong>{lead.name}</strong>
                    <small>{lead.businessName ?? lead.requirement ?? lead.platform}</small>
                  </span>
                  <span className={`score-pill ${lead.leadScore >= 80
                    ? 'score-high'
                    : lead.leadScore >= 60
                      ? 'score-medium'
                      : 'score-low'}`}>
                    {lead.leadScore}
                  </span>
                </li>
              ))}
            </ul>
          )
          : (
            <EmptyState
              icon={Bookmark}
              title={leads.length === 0 ? 'Your saved list is empty' : 'No saved lead matches'}
              description={leads.length === 0
                ? 'Save a result from a manual scan to see it in this overview.'
                : 'Change the search to find another saved lead.'}
            />
          )}
      </section>
    </div>
  )
}
