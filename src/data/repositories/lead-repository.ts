import { createLeadIdentityKey } from '../../leads/lead-identity'
import {
  leadRecordSchema,
  savedLeadSchema,
  type LeadRecord,
  type SavedLead,
} from '../../leads/types'
import type { LeadDatabase } from '../lead-database'

export type SavedLeadSortBy =
  | 'name'
  | 'leadScore'
  | 'confidence'
  | 'discoveredAt'
  | 'savedAt'

export interface SavedLeadQuery {
  query?: string
  category?: LeadRecord['category'] | 'all'
  opportunityClassification?: LeadRecord['opportunityClassification'] | 'all'
  minScore?: number
  maxScore?: number
  sortBy?: SavedLeadSortBy
  sortDirection?: 'asc' | 'desc'
}

export type SaveOutcome = 'saved' | 'updated'

export class SavedLeadNotFoundError extends Error {
  constructor(leadId: string) {
    super(`Saved lead "${leadId}" was not found.`)
    this.name = 'SavedLeadNotFoundError'
  }
}

export class DuplicateSavedLeadError extends Error {
  constructor() {
    super('Another saved lead already uses this platform and profile URL.')
    this.name = 'DuplicateSavedLeadError'
  }
}

type LeadEvidence = LeadRecord['evidence'][number]
type ContactProvenance = LeadRecord['contactProvenance'][number]

function uniqueEvidence(values: readonly LeadEvidence[]): LeadEvidence[] {
  const found = new Map<string, LeadEvidence>()
  for (const value of values) {
    const key = [
      value.sourceType,
      value.sourceLocation,
      value.reference,
      value.evidence,
    ].join('\u0000')
    found.set(key, value)
  }
  return [...found.values()]
}

function mergeContactProvenance(
  values: readonly ContactProvenance[],
): ContactProvenance[] {
  const found = new Map<string, ContactProvenance>()
  for (const value of values) {
    const key = [
      value.type,
      value.value,
      value.sourceUrl,
      value.extractionMethod,
      value.sourceType,
      value.sourceLocation,
    ].join('\u0000')
    const previous = found.get(key)
    found.set(key, previous
      ? {
        ...previous,
        evidence: uniqueEvidence([...previous.evidence, ...value.evidence]),
        confidence: Math.max(previous.confidence, value.confidence),
      }
      : value)
  }
  return [...found.values()]
}

export function getLeadIdentityKey(
  lead: Pick<LeadRecord, 'platform' | 'sourceUrl' | 'originalUrl'>,
): string {
  return createLeadIdentityKey(lead.platform, lead.sourceUrl, lead.originalUrl)
}

function searchText(lead: SavedLead): string {
  return [
    lead.name,
    lead.platform,
    lead.businessName,
    lead.businessType,
    lead.industry,
    lead.requirement,
    lead.description,
    lead.budget,
    lead.location,
    lead.originalUrl,
    lead.publicEmails.join(' '),
    lead.publicPhones.join(' '),
    lead.publicWhatsApp,
    lead.publicSocialProfiles.map((profile) => profile.url).join(' '),
    lead.evidence.map((item) => item.evidence).join(' '),
  ].filter(Boolean).join(' ').toLowerCase()
}

export function filterAndSortSavedLeads(
  leads: readonly SavedLead[],
  filters: SavedLeadQuery = {},
): SavedLead[] {
  const query = filters.query?.trim().toLowerCase() ?? ''
  const filtered = leads.filter((lead) => (
    (!query || searchText(lead).includes(query))
    && (!filters.category || filters.category === 'all' || lead.category === filters.category)
    && (
      !filters.opportunityClassification
      || filters.opportunityClassification === 'all'
      || lead.opportunityClassification === filters.opportunityClassification
    )
    && (filters.minScore === undefined || lead.leadScore >= filters.minScore)
    && (filters.maxScore === undefined || lead.leadScore <= filters.maxScore)
  ))
  const sortBy = filters.sortBy ?? 'savedAt'
  const direction = filters.sortDirection === 'asc' ? 1 : -1

  return filtered.sort((left, right) => {
    const comparison = sortBy === 'name'
      ? left.name.localeCompare(right.name)
      : sortBy === 'leadScore' || sortBy === 'confidence'
        ? left[sortBy] - right[sortBy]
        : left[sortBy].localeCompare(right[sortBy])
    return comparison === 0
      ? left.leadId.localeCompare(right.leadId)
      : comparison * direction
  })
}

export class LeadRepository {
  private readonly database: LeadDatabase
  private readonly now: () => string
  private readonly createId: () => string

  constructor(
    database: LeadDatabase,
    now: () => string = () => new Date().toISOString(),
    createId: () => string = () => `saved:${crypto.randomUUID()}`,
  ) {
    this.database = database
    this.now = now
    this.createId = createId
  }

  async listSavedLeads(filters: SavedLeadQuery = {}): Promise<SavedLead[]> {
    const rows = await this.database.leads.toArray()
    return filterAndSortSavedLeads(
      rows.map((row) => savedLeadSchema.parse(row)),
      filters,
    )
  }

  async findSavedLead(lead: LeadRecord): Promise<SavedLead | undefined> {
    const parsedLead = leadRecordSchema.parse(lead)
    const dedupeKey = getLeadIdentityKey(parsedLead)
    const row = await this.database.leads.where('dedupeKey').equals(dedupeKey).first()
    return row ? savedLeadSchema.parse(row) : undefined
  }

  async saveOrUpdate(
    value: LeadRecord,
  ): Promise<{ lead: SavedLead; outcome: SaveOutcome }> {
    const lead = leadRecordSchema.parse(value)
    const dedupeKey = getLeadIdentityKey(lead)

    return this.database.transaction('rw', this.database.leads, async () => {
      const existing = await this.database.leads.where('dedupeKey').equals(dedupeKey).first()
      const timestamp = this.now()
      const savedLead = existing
        ? this.updatedRecord(existing, lead, dedupeKey, timestamp, lead.discoveredAt)
        : savedLeadSchema.parse({
          ...lead,
          leadId: this.createId(),
          dedupeKey,
          sourceUrls: [lead.sourceUrl],
          savedAt: timestamp,
          lastSeenAt: lead.discoveredAt,
          updatedAt: timestamp,
        })

      await this.database.leads.put(savedLead)
      return {
        lead: savedLead,
        outcome: existing ? 'updated' : 'saved',
      }
    })
  }

  async updateSavedLead(leadId: string, value: LeadRecord): Promise<SavedLead> {
    const lead = leadRecordSchema.parse(value)
    const dedupeKey = getLeadIdentityKey(lead)

    return this.database.transaction('rw', this.database.leads, async () => {
      const existing = await this.database.leads.get(leadId)
      if (!existing) {
        throw new SavedLeadNotFoundError(leadId)
      }

      const duplicate = await this.database.leads.where('dedupeKey').equals(dedupeKey).first()
      if (duplicate && duplicate.leadId !== leadId) {
        throw new DuplicateSavedLeadError()
      }

      const updated = this.updatedRecord(
        existing,
        lead,
        dedupeKey,
        this.now(),
        existing.lastSeenAt,
      )
      await this.database.leads.put(updated)
      return updated
    })
  }

  async deleteSavedLead(leadId: string): Promise<boolean> {
    return this.database.transaction('rw', this.database.leads, async () => {
      const existing = await this.database.leads.get(leadId)
      if (!existing) {
        return false
      }
      await this.database.leads.delete(leadId)
      return true
    })
  }

  private updatedRecord(
    existingValue: SavedLead,
    lead: LeadRecord,
    dedupeKey: string,
    timestamp: string,
    lastSeenAt: string,
  ): SavedLead {
    const existing = savedLeadSchema.parse(existingValue)
    return savedLeadSchema.parse({
      ...lead,
      leadId: existing.leadId,
      dedupeKey,
      sourceUrls: [...new Set([...existing.sourceUrls, lead.sourceUrl])],
      discoveredAt: existing.discoveredAt,
      savedAt: existing.savedAt,
      lastSeenAt,
      updatedAt: timestamp,
      confidence: Math.max(existing.confidence, lead.confidence),
      evidence: uniqueEvidence([...existing.evidence, ...lead.evidence]),
      contactProvenance: mergeContactProvenance([
        ...existing.contactProvenance,
        ...lead.contactProvenance,
      ]),
    })
  }
}
