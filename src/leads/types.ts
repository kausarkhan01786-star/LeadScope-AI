import { z } from 'zod'

const safeWebUrlSchema = z.string().url().refine((value) => {
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:')
      && !url.username
      && !url.password
      && Boolean(url.hostname)
  } catch {
    return false
  }
}, 'Expected a credential-free HTTP(S) URL.')

const sourcePageUrlSchema = safeWebUrlSchema.refine((value) => {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}, 'Lead source pages must use HTTPS.')

const socialProfileSchema = z.object({
  platform: z.enum(['linkedin', 'facebook', 'instagram', 'x', 'youtube']),
  url: safeWebUrlSchema,
}).strict()

const evidenceSourceTypeSchema = z.enum([
  'document-title',
  'meta-tag',
  'canonical-link',
  'visible-text',
  'visible-anchor',
  'json-ld',
  'microdata',
  'rdfa',
])

const evidenceReferenceSchema = z.object({
  sourceType: evidenceSourceTypeSchema,
  sourceLocation: z.string().min(1),
  reference: z.string().min(1),
  evidence: z.string().min(1),
}).strict()

const contactProvenanceSchema = z.object({
  type: z.enum(['email', 'phone', 'whatsapp', 'social-profile', 'website']),
  value: z.string().min(1).max(500),
  sourceUrl: sourcePageUrlSchema,
  extractionMethod: z.string().min(1).max(120),
  sourceType: evidenceSourceTypeSchema,
  sourceLocation: z.string().min(1),
  evidenceReference: z.string().min(1),
  evidence: z.array(evidenceReferenceSchema).min(1).max(20),
  confidence: z.number().min(0).max(1),
  discoveredAt: z.iso.datetime(),
}).strict()

export const leadRecordSchema = z.object({
  leadId: z.string().min(1).max(4096),
  name: z.string().trim().min(1).max(180),
  platform: z.string().trim().min(1).max(255),
  sourceUrl: sourcePageUrlSchema,
  originalUrl: safeWebUrlSchema,
  businessName: z.string().trim().min(1).max(180).optional(),
  businessType: z.string().trim().min(1).max(100).optional(),
  industry: z.string().trim().min(1).max(100).optional(),
  requirement: z.string().trim().min(1).max(500).optional(),
  description: z.string().trim().min(1).max(2000).optional(),
  budget: z.string().trim().min(1).max(120).optional(),
  location: z.string().trim().min(1).max(120).optional(),
  publicEmails: z.array(z.string().email()).max(20),
  publicPhones: z.array(z.string().regex(/^\+?\d{7,15}$/)).max(20),
  publicWhatsApp: z.string().regex(/^\+?\d{7,15}$/).optional(),
  publicSocialProfiles: z.array(socialProfileSchema).max(20),
  contactProvenance: z.array(contactProvenanceSchema).max(500),
  websiteUrl: safeWebUrlSchema.optional(),
  platformMessageUrl: safeWebUrlSchema.optional(),
  category: z.enum([
    'potential-website-client',
    'business-listing',
    'buyer-request',
    'project-opportunity',
    'job-opportunity',
    'employer',
    'agency',
    'startup',
    'freelancer',
    'seller',
    'unclassified',
  ]),
  opportunityClassification: z.enum([
    'website-development',
    'wordpress',
    'shopify',
    'squarespace',
    'wix',
    'webflow',
    'react',
    'nextjs',
    'frontend-development',
    'cms-development',
    'general-web-services',
    'unclassified',
  ]),
  leadScore: z.number().int().min(0).max(100),
  scoreReasons: z.array(z.string().min(1).max(200)).max(20),
  confidence: z.number().min(0).max(1),
  evidence: z.array(evidenceReferenceSchema).min(1).max(3000),
  discoveredAt: z.iso.datetime(),
  dedupeKey: z.string().min(1).max(4096),
}).strict()

export type LeadRecord = z.infer<typeof leadRecordSchema>

export const savedLeadSchema = leadRecordSchema.extend({
  sourceUrls: z.array(sourcePageUrlSchema).min(1).max(100),
  savedAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
}).strict()

export type SavedLead = z.infer<typeof savedLeadSchema>

export function savedLeadToRecord(savedLead: SavedLead): LeadRecord {
  const record: Record<string, unknown> = { ...savedLead }
  delete record.sourceUrls
  delete record.savedAt
  delete record.lastSeenAt
  delete record.updatedAt
  return leadRecordSchema.parse(record)
}
