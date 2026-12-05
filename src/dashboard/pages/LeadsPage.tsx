import { Filter, Search, UsersRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { LeadTable } from '../../shared/components/LeadTable'
import type { DemoLead } from '../../shared/demo-data'
import { EmptyState } from '../../shared/ui/EmptyState'

interface LeadsPageProps {
  leads: DemoLead[]
  savedIds: ReadonlySet<string>
  searchQuery: string
  onSearchChange: (value: string) => void
  onToggleSaved: (leadId: string) => void
}

type ScoreFilter = 'any' | 'high' | 'medium' | 'low'

export function LeadsPage({
  leads,
  savedIds,
  searchQuery,
  onSearchChange,
  onToggleSaved,
}: LeadsPageProps) {
  const [role, setRole] = useState('all')
  const [score, setScore] = useState<ScoreFilter>('any')
  const filteredLeads = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return leads.filter((lead) => {
      const matchesQuery = `${lead.name} ${lead.role} ${lead.company} ${lead.category}`
        .toLowerCase()
        .includes(query)
      const matchesRole = role === 'all' || lead.role === role
      const matchesScore = score === 'any'
        || (score === 'high' && lead.score >= 80)
        || (score === 'medium' && lead.score >= 60 && lead.score < 80)
        || (score === 'low' && lead.score < 60)
      return matchesQuery && matchesRole && matchesScore
    })
  }, [leads, role, score, searchQuery])

  return (
    <div className="page-content">
      <section className="page-intro-row">
        <div>
          <div className="page-kicker">LEAD LIBRARY <span>· DEMO</span></div>
          <h2>Browse demo profiles</h2>
          <p>Browse and filter fictional sample profiles. No real contacts are shown.</p>
        </div>
        <span className="record-count">{filteredLeads.length} <span>of {leads.length} demo records</span></span>
      </section>

      <section className="panel lead-library-panel">
        <div className="lead-filters">
          <label className="lead-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search demo leads"
              aria-label="Search demo leads"
            />
          </label>
          <label className="filter-control">
            <Filter size={15} aria-hidden="true" />
            <span className="sr-only">Filter by role</span>
            <select value={role} onChange={(event) => setRole(event.target.value)}>
              <option value="all">All roles</option>
              {[...new Set(leads.map((lead) => lead.role))].map((item) => (
                <option key={item} value={item}>{item}</option>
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
        </div>
        {filteredLeads.length > 0
          ? <LeadTable leads={filteredLeads} savedIds={savedIds} onToggleSaved={onToggleSaved} />
          : <EmptyState icon={UsersRound} title="No matching demo leads" description="Adjust your search or filters to see sample profiles." />}
        <div className="table-footnote">Demo profiles only. Scores and company details are fictional and unverified.</div>
      </section>
    </div>
  )
}
