import Dexie, { type Table } from 'dexie'
import type { SavedLead } from '../leads/types'

export class LeadDatabase extends Dexie {
  leads!: Table<SavedLead, string>

  constructor(name = 'LeadScopeAI-LocalLeads') {
    super(name)
    this.version(1).stores({
      leads: '&leadId,&dedupeKey,platform,category,opportunityClassification,discoveredAt,savedAt,updatedAt',
    })
  }
}

export const leadDatabase = new LeadDatabase()
