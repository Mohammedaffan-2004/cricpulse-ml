import React from 'react'

interface KpiCardProps {
  title: string
  value: string
  subtitle?: string
  icon: React.ReactNode
  accent?: 'emerald' | 'amber' | 'sky' | 'rose'
}

const ACCENT_MAP = {
  emerald: 'from-emerald-500/15 to-emerald-500/5 border-emerald-500/20 text-emerald-400',
  amber: 'from-amber-500/15 to-amber-500/5 border-amber-500/20 text-amber-400',
  sky: 'from-sky-500/15 to-sky-500/5 border-sky-500/20 text-sky-400',
  rose: 'from-rose-500/15 to-rose-500/5 border-rose-500/20 text-rose-400',
}

export function KpiCard({ title, value, subtitle, icon, accent = 'emerald' }: KpiCardProps) {
  return (
    <div className="glass-card rounded-2xl p-5 transition-colors hover:border-slate-600/40">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{title}</p>
          <p className="font-display mt-2 text-2xl font-bold text-white">{value}</p>
          {subtitle && (
            <p className="mt-1 text-xs leading-snug text-slate-400">{subtitle}</p>
          )}
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br ${ACCENT_MAP[accent]}`}
        >
          {icon}
        </div>
      </div>
    </div>
  )
}
