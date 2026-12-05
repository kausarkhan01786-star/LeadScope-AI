import { Radar } from 'lucide-react'

interface BrandProps {
  compact?: boolean
}

export function Brand({ compact = false }: BrandProps) {
  return (
    <div className={`brand flex items-center gap-2.5 ${compact ? 'brand-compact' : ''}`}>
      <span className="brand-mark" aria-hidden="true">
        <Radar size={20} strokeWidth={2.2} />
      </span>
      <span className="brand-copy">
        <span className="brand-name">LeadScope <span>AI</span></span>
        {!compact && <span className="brand-tagline">AI-Powered Client Intelligence</span>}
      </span>
    </div>
  )
}

export function DemoBadge() {
  return <span className="demo-badge">DEMO DATA</span>
}
