export type EvidenceSourceType =
  | 'document-title'
  | 'meta-tag'
  | 'canonical-link'
  | 'visible-text'
  | 'visible-anchor'
  | 'json-ld'
  | 'microdata'
  | 'rdfa'

export interface EvidenceReference {
  sourceType: EvidenceSourceType
  sourceLocation: string
  reference: string
  evidence: string
}

export interface EvidenceProvenance {
  sourceType: EvidenceSourceType
  sourceLocation: string
  evidenceReference: string
  evidence: readonly EvidenceReference[]
  confidence: number
}
