import type { LucideIcon } from 'lucide-react'

interface MetricCardProps {
  label: string
  value: number
  detail: string
  icon: LucideIcon
  tone?: 'violet' | 'blue' | 'green' | 'amber'
}

export function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone = 'violet',
}: MetricCardProps) {
  return (
    <article className="metric-card">
      <div className="metric-topline">
        <span className="metric-label">{label}</span>
        <span className={`metric-icon metric-icon-${tone}`} aria-hidden="true">
          <Icon size={17} strokeWidth={1.9} />
        </span>
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-detail">{detail}</div>
    </article>
  )
}
