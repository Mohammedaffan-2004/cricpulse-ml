import { useState } from 'react'
import { Activity, Cpu, Download, FileSpreadsheet, Users } from 'lucide-react'
import {
  downloadClassificationReport,
  downloadConsistencyReport,
  downloadPlayersReport,
  getErrorMessage,
} from '../services/api'

export function ReportsPage() {
  const [downloading, setDownloading] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const runDownload = async (key: string, label: string, fn: () => Promise<void>) => {
    setDownloading(key)
    setError(null)
    setSuccess(null)
    try {
      await fn()
      setSuccess(`Downloaded ${label} successfully.`)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setDownloading(null)
    }
  }

  const cards = [
    {
      key: 'players',
      title: 'Player Analysis Report',
      description:
        'Exports complete batting statistics for all players enriched with ML cluster labels, consistency scores, and trend indicators.',
      file: 'cricpulse_player_analysis.csv',
      icon: Users,
      accent: 'text-sky-400 bg-sky-500/15',
      action: () => downloadPlayersReport(),
    },
    {
      key: 'ml',
      title: 'ML Classification Report',
      description:
        'Exports K-Means clustering assignments, assigned statistical role labels, and normalized batting features.',
      file: 'cricpulse_ml_classification.csv',
      icon: Cpu,
      accent: 'text-emerald-400 bg-emerald-500/15',
      action: () => downloadClassificationReport(),
    },
    {
      key: 'consistency',
      title: 'Consistency Analyzer Report',
      description:
        'Exports match-wise variance, standard deviation, coefficient of variation (CV), IQR, composite score, and OLS trend slope.',
      file: 'cricpulse_consistency_report.csv',
      icon: Activity,
      accent: 'text-amber-400 bg-amber-500/15',
      action: () => downloadConsistencyReport(10),
    },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Reports & CSV Export</h1>
        <p className="text-sm text-slate-400">
          Download structured CSV reports generated live from the active dataset and ML models.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {cards.map(({ key, title, description, file, icon: Icon, accent, action }) => (
          <div key={key} className="glass-card flex flex-col justify-between rounded-2xl p-6">
            <div>
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${accent}`}>
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="font-display mt-4 text-lg font-semibold text-white">{title}</h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">{description}</p>
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-300">
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
                {file}
              </p>
            </div>
            <button
              onClick={() => runDownload(key, file, action)}
              disabled={downloading === key}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {downloading === key ? 'Generating CSV...' : 'Download CSV'}
            </button>
          </div>
        ))}
      </div>

      <div className="glass-card rounded-2xl p-5">
        <h3 className="font-display text-sm font-semibold text-white">Comparison Report Export</h3>
        <p className="mt-1 text-xs text-slate-400">
          To export a custom side-by-side player comparison CSV, open the{' '}
          <strong className="text-slate-200">Player Comparison</strong> module, select 2–5 players,
          and click <strong className="text-emerald-300">Export Comparison CSV</strong>.
        </p>
      </div>
    </div>
  )
}
