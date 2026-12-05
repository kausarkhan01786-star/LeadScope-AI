import { useState, type FormEvent } from 'react'
import type { LeadRecord, SavedLead } from '../../leads/types'
import { leadRecordSchema, savedLeadToRecord } from '../../leads/types'
import { LeadResultCard } from '../../popup/components/LeadResultCard'

interface SavedLeadCardProps {
  lead: SavedLead
  busyAction: 'update' | 'delete' | null
  onUpdate: (lead: LeadRecord) => Promise<boolean>
  onDelete: () => void
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The lead details are invalid.'
}

export function SavedLeadCard({
  lead,
  busyAction,
  onUpdate,
  onDelete,
}: SavedLeadCardProps) {
  const isBusy = busyAction !== null
  const [isEditing, setIsEditing] = useState(false)
  const [name, setName] = useState(lead.name)
  const [businessName, setBusinessName] = useState(lead.businessName ?? '')
  const [requirement, setRequirement] = useState(lead.requirement ?? '')
  const [description, setDescription] = useState(lead.description ?? '')
  const [budget, setBudget] = useState(lead.budget ?? '')
  const [location, setLocation] = useState(lead.location ?? '')
  const [formError, setFormError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const updated = savedLeadToRecord(lead)
    updated.name = name.trim()

    const optionalFields = [
      'businessName',
      'requirement',
      'description',
      'budget',
      'location',
    ] as const
    for (const field of optionalFields) {
      delete updated[field]
    }

    const optionalValues = {
      ...(businessName.trim() ? { businessName: businessName.trim() } : {}),
      ...(requirement.trim() ? { requirement: requirement.trim() } : {}),
      ...(description.trim() ? { description: description.trim() } : {}),
      ...(budget.trim() ? { budget: budget.trim() } : {}),
      ...(location.trim() ? { location: location.trim() } : {}),
    }

    try {
      const validated = leadRecordSchema.parse({ ...updated, ...optionalValues })
      setFormError('')
      if (await onUpdate(validated)) {
        setIsEditing(false)
      }
    } catch (error) {
      setFormError(errorMessage(error))
    }
  }

  return (
    <div className="saved-lead-item">
      <LeadResultCard
        lead={savedLeadToRecord(lead)}
        isSaved
        isDeleting={busyAction === 'delete'}
        isActionBusy={isBusy}
        onEdit={() => setIsEditing((current) => !current)}
        onDelete={onDelete}
      />
      <p className="saved-lead-timestamps">
        Saved {new Date(lead.savedAt).toLocaleString()} · Last seen {new Date(lead.lastSeenAt).toLocaleString()}
      </p>
      {isEditing && (
        <form className="saved-lead-edit-form" onSubmit={(event) => void handleSubmit(event)}>
          <h4>Edit saved lead</h4>
          <label>
            <span>Name</span>
            <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={180} />
          </label>
          <label>
            <span>Business name</span>
            <input value={businessName} onChange={(event) => setBusinessName(event.target.value)} maxLength={180} />
          </label>
          <label>
            <span>Requirement</span>
            <input value={requirement} onChange={(event) => setRequirement(event.target.value)} maxLength={500} />
          </label>
          <label>
            <span>Description</span>
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={3} />
          </label>
          <div className="saved-lead-edit-fields">
            <label>
              <span>Budget</span>
              <input value={budget} onChange={(event) => setBudget(event.target.value)} maxLength={120} />
            </label>
            <label>
              <span>Location</span>
              <input value={location} onChange={(event) => setLocation(event.target.value)} maxLength={120} />
            </label>
          </div>
          {formError && <p className="persistence-message persistence-error" role="alert">{formError}</p>}
          <div className="saved-lead-edit-actions">
            <button className="button-primary" type="submit" disabled={isBusy}>Save changes</button>
            <button className="button-secondary" type="button" onClick={() => setIsEditing(false)}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  )
}
