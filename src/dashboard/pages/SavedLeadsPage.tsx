import { Bookmark } from 'lucide-react'
import { LeadTable } from '../../shared/components/LeadTable'
import type { DemoLead } from '../../shared/demo-data'
import { EmptyState } from '../../shared/ui/EmptyState'

interface SavedLeadsPageProps {
  leads: DemoLead[]
  savedIds: ReadonlySet<string>
  searchQuery: string
  onToggleSaved: (leadId: string) => void
}

export function SavedLeadsPage({ leads, savedIds, searchQuery, onToggleSaved }: SavedLeadsPageProps) {
  const query = searchQuery.trim().toLowerCase()
  const savedLeads = leads.filter((lead) =>
    savedIds.has(lead.id)
    && `${lead.name} ${lead.role} ${lead.company}`.toLowerCase().includes(query),
  )

  return (
    <div className="page-content">
      <section className="page-intro-row">
        <div>
          <div className="page-kicker">YOUR SHORTLIST <span>· DEMO</span></div>
          <h2>Your saved shortlist</h2>
          <p>Keep example profiles close while exploring the interface.</p>
        </div>
        <span className="record-count">{savedLeads.length} <span>saved examples</span></span>
      </section>

      <section className="panel saved-panel">
        {savedLeads.length > 0
          ? <LeadTable leads={savedLeads} savedIds={savedIds} onToggleSaved={onToggleSaved} />
          : <EmptyState
            icon={Bookmark}
            title={query ? 'No saved demo matches' : 'Your saved list is empty'}
            description={query
              ? 'Try another search or save a sample profile from All Leads.'
              : 'Save a demo profile from All Leads to see it in this preview list.'}
          />}
        <div className="table-footnote">Saved state exists only in this page session and uses demo records.</div>
      </section>
    </div>
  )
}
