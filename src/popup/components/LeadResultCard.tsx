import { BookmarkPlus, ExternalLink, Pencil, Trash2 } from 'lucide-react'
import type { LeadRecord } from '../../leads/types'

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

function ContactValue({ children }: { children: string }) {
  return <span className="lead-contact-value">{children}</span>
}

interface LeadResultCardProps {
  lead: LeadRecord
  isSaved?: boolean
  isSaving?: boolean
  isDeleting?: boolean
  isActionBusy?: boolean
  onSave?: () => void
  onEdit?: () => void
  onDelete?: () => void
}

export function LeadResultCard({
  lead,
  isSaved = false,
  isSaving = false,
  isDeleting = false,
  isActionBusy = false,
  onSave,
  onEdit,
  onDelete,
}: LeadResultCardProps) {
  return (
    <article className="discovered-lead-card">
      <header className="discovered-lead-heading">
        <div>
          <span className="lead-category">{categoryLabels[lead.category]}</span>
          <h3>{lead.name}</h3>
          <p>{lead.platform}</p>
        </div>
        <span className="lead-score" aria-label={`Rule-based score ${lead.leadScore} out of 100`}>
          {lead.leadScore}
        </span>
      </header>

      {lead.requirement && (
        <p className="lead-requirement">{lead.requirement}</p>
      )}
      {lead.description && (
        <p className="lead-description">{lead.description}</p>
      )}

      <dl className="lead-attributes">
        {lead.businessName && (
          <div><dt>Business</dt><dd>{lead.businessName}</dd></div>
        )}
        {lead.industry && (
          <div><dt>Industry</dt><dd>{lead.industry}</dd></div>
        )}
        {lead.budget && (
          <div><dt>Budget</dt><dd>{lead.budget}</dd></div>
        )}
        {lead.location && (
          <div><dt>Location</dt><dd>{lead.location}</dd></div>
        )}
        <div>
          <dt>Opportunity</dt>
          <dd>{lead.opportunityClassification.replaceAll('-', ' ')}</dd>
        </div>
      </dl>

      <section className="lead-contacts" aria-label="Public contact information">
        <strong>Public contact</strong>
        <div><span>Email</span>
          {lead.publicEmails.length > 0
            ? lead.publicEmails.map((email) => <ContactValue key={email}>{email}</ContactValue>)
            : <ContactValue>Not publicly available</ContactValue>}
        </div>
        <div><span>Phone</span>
          {lead.publicPhones.length > 0
            ? lead.publicPhones.map((phone) => <ContactValue key={phone}>{phone}</ContactValue>)
            : <ContactValue>Not publicly available</ContactValue>}
        </div>
        <div><span>WhatsApp</span>
          {lead.publicWhatsApp
            ? <ContactValue>{lead.publicWhatsApp}</ContactValue>
            : <ContactValue>Not publicly available</ContactValue>}
        </div>
        <div><span>Social profiles</span>
          {lead.publicSocialProfiles.length > 0
            ? lead.publicSocialProfiles.map((profile) => (
              <a
                key={`${profile.platform}:${profile.url}`}
                href={profile.url}
                target="_blank"
                rel="noreferrer"
              >
                {profile.platform}
              </a>
            ))
            : <ContactValue>Not publicly available</ContactValue>}
        </div>
        {lead.websiteUrl && (
          <div><span>Website</span>
            <a href={lead.websiteUrl} target="_blank" rel="noreferrer">{lead.websiteUrl}</a>
          </div>
        )}
      </section>

      <footer className="lead-card-footer">
        <a href={lead.originalUrl} target="_blank" rel="noreferrer">
          Open profile or project <ExternalLink size={12} aria-hidden="true" />
        </a>
        <span>{Math.round(lead.confidence * 100)}% evidence confidence</span>
      </footer>

      {(onSave || onEdit || onDelete) && (
        <div className="lead-card-actions">
          {onSave && (
            <button
              className="button-secondary"
              type="button"
              onClick={onSave}
              disabled={isSaving || isActionBusy}
            >
              <BookmarkPlus size={14} aria-hidden="true" />
              {isSaving ? 'Saving…' : isSaved ? 'Update saved lead' : 'Save lead'}
            </button>
          )}
          {onEdit && (
            <button className="button-secondary" type="button" onClick={onEdit} disabled={isActionBusy}>
              <Pencil size={14} aria-hidden="true" /> Edit details
            </button>
          )}
          {onDelete && (
            <button
              className="button-secondary button-danger"
              type="button"
              onClick={onDelete}
              disabled={isDeleting || isActionBusy}
            >
              <Trash2 size={14} aria-hidden="true" />
              {isDeleting ? 'Removing…' : 'Remove saved lead'}
            </button>
          )}
        </div>
      )}

      <details className="lead-evidence">
        <summary>Why this score · {lead.evidence.length} evidence references</summary>
        <ul>
          {lead.scoreReasons.map((reason) => <li key={reason}>{reason}</li>)}
        </ul>
        {lead.evidence.map((item, index) => (
          <p key={`${item.reference}:${index}`}>
            <strong>{item.sourceType}</strong> · {item.sourceLocation}
            <span>{item.evidence}</span>
          </p>
        ))}
      </details>
    </article>
  )
}
