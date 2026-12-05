import { Download, Filter, Search, UsersRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  filterAndSortSavedLeads,
  type SavedLeadSortBy,
} from '../../data/repositories/lead-repository'
import type { LeadRecord, SavedLead } from '../../leads/types'
import { EmptyState } from '../../shared/ui/EmptyState'
import { SavedLeadCard } from '../components/SavedLeadCard'

interface LeadsPageProps {
  leads: SavedLead[]
  searchQuery: string
  onSearchChange: (value: string) => void
  busyLeadId: string | null
  busyAction: 'update' | 'delete' | null
  onUpdate: (leadId: string, lead: LeadRecord) => Promise<boolean>
  onDelete: (leadId: string) => void
  onExport: (leads: readonly SavedLead[]) => void
}

type ScoreFilter = 'any' | 'high' | 'medium' | 'low'
type LeadCategory = LeadRecord['category'] | 'all'
type Opportunity = LeadRecord['opportunityClassification'] | 'all'

const categoryLabels: Record<LeadRecord['category'], string> = {
  'potential-website-client': 'Potential website client',
  'business-listing': 'Business listing',
  'buyer-request': 'Buyer request',
  'project-opportunity': 'Project opportunity',
  'job-opportunity': 'Job opportunity',
  employer: 'Employer',
  agency: 'Agency',
  startup: 'Startup',
  freelancer: 'Freelancer',
  seller: 'Seller',
  unclassified: 'Unclassified',
}

const opportunityLabels: Record<LeadRecord['opportunityClassification'], string> = {
  'website-development': 'Website development',
  wordpress: 'WordPress',
  shopify: 'Shopify',
  squarespace: 'Squarespace',
  wix: 'Wix',
  webflow: 'Webflow',
  react: 'React',
  nextjs: 'Next.js',
  'frontend-development': 'Frontend development',
  'cms-development': 'CMS development',
  'general-web-services': 'General web services',
  unclassified: 'Unclassified',
}

export function LeadsPage({
  leads,
  searchQuery,
  onSearchChange,
  busyLeadId,
  busyAction,
  onUpdate,
  onDelete,
  onExport,
}: LeadsPageProps) {
  const [category, setCategory] = useState<LeadCategory>('all')
  const [opportunity, setOpportunity] = useState<Opportunity>('all')
  const [score, setScore] = useState<ScoreFilter>('any')
  const [sortBy, setSortBy] = useState<SavedLeadSortBy>('savedAt')
  const filteredLeads = useMemo(() => {
    const scoreRange = score === 'high'
      ? { minScore: 80 }
      : score === 'medium'
        ? { minScore: 60, maxScore: 79 }
        : score === 'low'
          ? { maxScore: 59 }
          : {}

    return filterAndSortSavedLeads(leads, {
      query: searchQuery,
      category,
      opportunityClassification: opportunity,
      sortBy,
      sortDirection: sortBy === 'name' ? 'asc' : 'desc',
      ...scoreRange,
    })
  }, [category, leads, opportunity, score, searchQuery, sortBy])

  return (
    <div className="page-content">
      <section className="page-intro-row">
        <div>
          <div className="page-kicker">LOCAL LEAD LIBRARY</div>
          <h2>Saved leads</h2>
          <p>Only records you explicitly saved from a manual scan appear here.</p>
        </div>
        <span className="record-count">
          {filteredLeads.length} <span>of {leads.length} saved</span>
        </span>
      </section>

      <section className="panel lead-library-panel">
        <div className="lead-filters">
          <label className="lead-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Name, service, contact, evidence…"
              aria-label="Search saved leads"
            />
          </label>
          <label className="filter-control">
            <Filter size={15} aria-hidden="true" />
            <span className="sr-only">Filter by category</span>
            <select value={category} onChange={(event) => setCategory(event.target.value as LeadCategory)}>
              <option value="all">All categories</option>
              {Object.entries(categoryLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="filter-control">
            <span className="sr-only">Filter by opportunity</span>
            <select value={opportunity} onChange={(event) => setOpportunity(event.target.value as Opportunity)}>
              <option value="all">All services</option>
              {Object.entries(opportunityLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="filter-control">
            <span className="sr-only">Filter by score</span>
            <select value={score} onChange={(event) => setScore(event.target.value as ScoreFilter)}>
              <option value="any">Any score</option>
              <option value="high">High · 80+</option>
              <option value="medium">Medium · 60–79</option>
              <option value="low">Low · under 60</option>
            </select>
          </label>
          <label className="filter-control">
            <span className="sr-only">Sort saved leads</span>
            <select value={sortBy} onChange={(event) => setSortBy(event.target.value as SavedLeadSortBy)}>
              <option value="savedAt">Recently saved</option>
              <option value="discoveredAt">Recently discovered</option>
              <option value="leadScore">Lead score</option>
              <option value="confidence">Evidence confidence</option>
              <option value="name">Name</option>
            </select>
          </label>
          <button
            className="button-secondary export-button"
            type="button"
            onClick={() => onExport(filteredLeads)}
            disabled={filteredLeads.length === 0}
          >
            <Download size={15} aria-hidden="true" /> Export CSV
          </button>
        </div>

        {filteredLeads.length > 0
          ? (
            <div className="saved-lead-list">
              {filteredLeads.map((lead) => (
                <SavedLeadCard
                  key={lead.leadId}
                  lead={lead}
                  busyAction={busyLeadId === lead.leadId ? busyAction : null}
                  onUpdate={(record) => onUpdate(lead.leadId, record)}
                  onDelete={() => onDelete(lead.leadId)}
                />
              ))}
            </div>
          )
          : (
            <EmptyState
              icon={UsersRound}
              title={leads.length === 0 ? 'No saved leads yet' : 'No saved leads match'}
              description={leads.length === 0
                ? 'Scan an eligible page from the extension popup, then save individual results to build your local library.'
                : 'Try a different search or adjust your filters.'}
            />
          )}
        <div className="table-footnote">
          Saved lead records, evidence, and contact provenance stay in this browser profile. Unsaved scan results are temporary.
        </div>
      </section>
    </div>
  )
}
