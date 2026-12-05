import type { SavedLead } from './types'

const columns: ReadonlyArray<{
  header: string
  value: (lead: SavedLead) => string | number
}> = [
  { header: 'Lead ID', value: (lead) => lead.leadId },
  { header: 'Name', value: (lead) => lead.name },
  { header: 'Platform', value: (lead) => lead.platform },
  { header: 'Source URL', value: (lead) => lead.sourceUrl },
  { header: 'Source URLs', value: (lead) => lead.sourceUrls.join(' | ') },
  { header: 'Profile or project URL', value: (lead) => lead.originalUrl },
  { header: 'Business name', value: (lead) => lead.businessName ?? '' },
  { header: 'Business type', value: (lead) => lead.businessType ?? '' },
  { header: 'Industry', value: (lead) => lead.industry ?? '' },
  { header: 'Requirement', value: (lead) => lead.requirement ?? '' },
  { header: 'Description', value: (lead) => lead.description ?? '' },
  { header: 'Budget', value: (lead) => lead.budget ?? '' },
  { header: 'Location', value: (lead) => lead.location ?? '' },
  { header: 'Public emails', value: (lead) => lead.publicEmails.join(' | ') },
  { header: 'Public phones', value: (lead) => lead.publicPhones.join(' | ') },
  { header: 'Public WhatsApp', value: (lead) => lead.publicWhatsApp ?? '' },
  {
    header: 'Public social profiles',
    value: (lead) => lead.publicSocialProfiles
      .map((profile) => `${profile.platform}: ${profile.url}`)
      .join(' | '),
  },
  { header: 'Business website', value: (lead) => lead.websiteUrl ?? '' },
  { header: 'Platform message URL', value: (lead) => lead.platformMessageUrl ?? '' },
  { header: 'Category', value: (lead) => lead.category },
  { header: 'Opportunity classification', value: (lead) => lead.opportunityClassification },
  { header: 'Lead score', value: (lead) => lead.leadScore },
  { header: 'Score reasons', value: (lead) => lead.scoreReasons.join(' | ') },
  { header: 'Confidence', value: (lead) => lead.confidence },
  { header: 'Evidence', value: (lead) => JSON.stringify(lead.evidence) },
  { header: 'Contact provenance', value: (lead) => JSON.stringify(lead.contactProvenance) },
  { header: 'Discovered at', value: (lead) => lead.discoveredAt },
  { header: 'Saved at', value: (lead) => lead.savedAt },
  { header: 'Last seen at', value: (lead) => lead.lastSeenAt },
  { header: 'Updated at', value: (lead) => lead.updatedAt },
]

function csvCell(value: string | number): string {
  let text = String(value)
  if (typeof value === 'string' && /^\s*[=+\-@]/.test(text)) {
    text = `'${text}`
  }
  return `"${text.replaceAll('"', '""')}"`
}

export function serializeSavedLeadsCsv(leads: readonly SavedLead[]): string {
  const rows = [
    columns.map(({ header }) => csvCell(header)).join(','),
    ...leads.map((lead) => columns
      .map(({ value }) => csvCell(value(lead)))
      .join(',')),
  ]
  return `\uFEFF${rows.join('\r\n')}`
}

export function downloadSavedLeadsCsv(
  leads: readonly SavedLead[],
  now: Date = new Date(),
): void {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('CSV download is unavailable in this environment.')
  }

  const blob = new Blob([serializeSavedLeadsCsv(leads)], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `leadscope-saved-leads-${now.toISOString().slice(0, 10)}.csv`
  try {
    link.click()
  } finally {
    URL.revokeObjectURL(url)
  }
}
