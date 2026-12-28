export function formatNumber(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export const CLUSTER_COLORS = [
  '#10b981', // emerald
  '#f59e0b', // amber
  '#38bdf8', // sky
  '#f43f5e', // rose
  '#a78bfa', // violet
  '#fb923c', // orange
  '#2dd4bf', // teal
  '#e879f9', // fuchsia
]

export function getTrendBadgeClass(trend: string | null | undefined): string {
  switch (trend?.toLowerCase()) {
    case 'improving':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
    case 'declining':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/30'
    default:
      return 'bg-slate-500/15 text-slate-300 border-slate-500/30'
  }
}

export function getTierBadgeClass(tier: string | null | undefined): string {
  switch (tier?.toLowerCase()) {
    case 'elite':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
    case 'high':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30'
    case 'moderate':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30'
    default:
      return 'bg-rose-500/15 text-rose-300 border-rose-500/30'
  }
}
