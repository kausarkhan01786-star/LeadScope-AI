import { Bookmark, BookmarkCheck } from 'lucide-react'
import type { DemoLead } from '../demo-data'

interface LeadTableProps {
  leads: DemoLead[]
  savedIds: ReadonlySet<string>
  onToggleSaved: (leadId: string) => void
}

export function LeadTable({ leads, savedIds, onToggleSaved }: LeadTableProps) {
  return (
    <div className="table-scroll">
      <table className="lead-table">
        <thead>
          <tr>
            <th scope="col">Demo contact</th>
            <th scope="col">Role</th>
            <th scope="col">Company</th>
            <th scope="col">Score</th>
            <th scope="col">Added</th>
            <th scope="col"><span className="sr-only">Save</span></th>
          </tr>
        </thead>
        <tbody>
          {leads.map((lead) => {
            const isSaved = savedIds.has(lead.id)
            return (
              <tr key={lead.id}>
                <td>
                  <div className="table-person">
                    <span className="person-avatar" aria-hidden="true">
                      {lead.name.split(' ').map((part) => part[0]).join('')}
                    </span>
                    <span>
                      <strong>{lead.name}</strong>
                      <small>Demo profile</small>
                    </span>
                  </div>
                </td>
                <td>{lead.role}</td>
                <td>
                  <span className="company-name">{lead.company}</span>
                  <small className="company-category">{lead.category}</small>
                </td>
                <td>
                  <span className={`score-pill ${lead.score >= 80 ? 'score-high' : lead.score >= 60 ? 'score-medium' : 'score-low'}`}>
                    {lead.score}
                  </span>
                </td>
                <td>{lead.daysAgo === 0 ? 'Today' : `${lead.daysAgo}d ago`}</td>
                <td>
                  <button
                    className={`table-save ${isSaved ? 'is-saved' : ''}`}
                    type="button"
                    aria-label={`${isSaved ? 'Remove' : 'Save'} ${lead.name} ${isSaved ? 'from' : 'to'} saved demo leads`}
                    onClick={() => onToggleSaved(lead.id)}
                  >
                    {isSaved
                      ? <BookmarkCheck size={17} aria-hidden="true" />
                      : <Bookmark size={17} aria-hidden="true" />}
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
