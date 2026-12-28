import { useEffect, useState } from 'react'
import { Activity, Download, Info, Minus, TrendingDown, TrendingUp } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews'
import {
  downloadConsistencyReport,
  fetchConsistencyList,
  fetchPlayerConsistency,
  getErrorMessage,
} from '../services/api'
import type { ConsistencyResult, PageKey } from '../types'
import { getTierBadgeClass, getTrendBadgeClass } from '../utils/format'

export function ConsistencyPage({
  onNavigate,
  refreshToken,
}: {
  onNavigate: (page: PageKey) => void
  refreshToken: number
}) {
  const [list, setList] = useState<ConsistencyResult[]>([])
  const [selected, setSelected] = useState<ConsistencyResult | null>(null)
  const [minInnings, setMinInnings] = useState(20)
  const [trendFilter, setTrendFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchConsistencyList({
        min_innings: minInnings,
        trend: trendFilter,
        limit: 50,
      })
      setList(data)
      if (data.length > 0) {
        const detail = await fetchPlayerConsistency(data[0].player)
        setSelected(detail)
      } else {
        setSelected(null)
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [minInnings, trendFilter, refreshToken])

  const handleSelect = async (player: string) => {
    try {
      const detail = await fetchPlayerConsistency(player)
      setSelected(detail)
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display flex items-center gap-2 text-2xl font-bold text-white">
            <Activity className="h-6 w-6 text-emerald-400" />
            Performance Consistency Analyzer
          </h1>
          <p className="text-sm text-slate-400">
            Unique match-wise variance, composite consistency scoring, and linear trend detection.
          </p>
        </div>
        {list.length > 0 && (
          <button
            onClick={() => downloadConsistencyReport(minInnings)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-emerald-500/40"
          >
            <Download className="h-4 w-4" /> Export Consistency CSV
          </button>
        )}
      </div>

      {/* Methodology callout */}
      <div className="glass-card rounded-2xl border-emerald-500/20 bg-emerald-500/5 p-4">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          <div className="text-xs text-slate-300 space-y-1">
            <p className="font-semibold text-emerald-300">Documented Mathematical Methodology</p>
            <p>
              Computed strictly from <strong>match-wise innings</strong> (never season aggregates):{' '}
              <code className="rounded bg-slate-900 px-1.5 py-0.5 text-emerald-200">
                Score = 0.50 × (100 / (1 + CV)) + 0.30 × (20+ Innings %) + 0.20 × (100 − Single-Digit %)
              </code>
              , where <code className="text-emerald-200">CV = σ / μ</code>.
            </p>
            <p className="text-slate-400">
              Trend is classified via ordinary least-squares slope over chronological innings: Improving (≥ +0.12 runs/inn), Declining (≤ −0.12 runs/inn), or Stable.
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={minInnings}
          onChange={(e) => setMinInnings(Number(e.target.value))}
          className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
        >
          <option value={10}>Min 10 Innings</option>
          <option value={20}>Min 20 Innings</option>
          <option value={30}>Min 30 Innings</option>
          <option value={50}>Min 50 Innings</option>
        </select>
        <select
          value={trendFilter}
          onChange={(e) => setTrendFilter(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
        >
          <option value="all">All Trends</option>
          <option value="improving">Improving Only</option>
          <option value="stable">Stable Only</option>
          <option value="declining">Declining Only</option>
        </select>
      </div>

      {error && <ErrorState message={error} onRetry={load} />}

      {loading ? (
        <LoadingState message="Analyzing match-wise consistency..." />
      ) : list.length === 0 ? (
        <EmptyState
          title="No Match-Wise Consistency Data"
          description="Match-wise consistency requires match-level batting logs. Upload a match-wise CSV or restore the default Cricsheet IPL dataset."
          actionLabel="Manage Dataset"
          onAction={() => onNavigate('dataset')}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left: Top Consistency Comparison Chart + Selected Player Detail */}
          <div className="space-y-6 xl:col-span-7">
            <div className="glass-card rounded-2xl p-5">
              <h2 className="font-display text-base font-semibold text-white">
                Top 10 Most Consistent Players
              </h2>
              <p className="mb-4 text-xs text-slate-400">
                Composite consistency score (0–100) · Click a bar to inspect trajectory
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={list.slice(0, 10)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="player" stroke="#94a3b8" fontSize={10} interval={0} angle={-18} textAnchor="end" height={50} />
                    <YAxis domain={[0, 100]} stroke="#64748b" fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: 12,
                      }}
                    />
                    <Bar
                      dataKey="consistency_score"
                      fill="#10b981"
                      radius={[6, 6, 0, 0]}
                      cursor="pointer"
                      name="Consistency Score"
                      onClick={(entry) => {
                        if (entry?.player) handleSelect(String(entry.player))
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {selected && (
              <div className="glass-card rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold text-white">{selected.player}</h2>
                    <p className="text-xs text-slate-400">
                      {selected.innings_analyzed} match innings analyzed · Slope: {selected.trend_slope >= 0 ? '+' : ''}{selected.trend_slope} runs/inn
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${getTierBadgeClass(selected.consistency_tier)}`}>
                      {selected.consistency_tier} ({selected.consistency_score})
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold ${getTrendBadgeClass(selected.trend)}`}>
                      {selected.trend === 'Improving' ? (
                        <TrendingUp className="h-3.5 w-3.5" />
                      ) : selected.trend === 'Declining' ? (
                        <TrendingDown className="h-3.5 w-3.5" />
                      ) : (
                        <Minus className="h-3.5 w-3.5" />
                      )}
                      {selected.trend}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-900/60 p-3 border border-slate-800">
                    <p className="text-[11px] text-slate-400">Mean / Std Dev</p>
                    <p className="font-display text-sm font-bold text-white">
                      {selected.mean_runs} ± {selected.std_dev_runs}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-900/60 p-3 border border-slate-800">
                    <p className="text-[11px] text-slate-400">Coeff. of Variation</p>
                    <p className="font-display text-sm font-bold text-amber-300">
                      {selected.coefficient_of_variation}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-900/60 p-3 border border-slate-800">
                    <p className="text-[11px] text-slate-400">20+ Runs Rate</p>
                    <p className="font-display text-sm font-bold text-emerald-300">
                      {selected.twenty_plus_pct}%
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-900/60 p-3 border border-slate-800">
                    <p className="text-[11px] text-slate-400">Single-Digit Rate</p>
                    <p className="font-display text-sm font-bold text-rose-300">
                      {selected.single_digit_pct}%
                    </p>
                  </div>
                </div>

                {selected.rolling_series.length > 0 && (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={selected.rolling_series}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="date" stroke="#64748b" fontSize={10} hide />
                        <YAxis stroke="#64748b" fontSize={12} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            borderColor: '#334155',
                            borderRadius: 12,
                          }}
                        />
                        <Line type="monotone" dataKey="runs" stroke="#64748b" dot={{ r: 2 }} strokeWidth={1} name="Runs" />
                        <Line type="monotone" dataKey="rolling_avg" stroke="#f59e0b" dot={false} strokeWidth={2.5} name="5-Inn Rolling Avg" />
                        <Line type="monotone" dataKey="trend_line" stroke="#10b981" dot={false} strokeDasharray="5 5" strokeWidth={2} name="OLS Trend Line" />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Ranking Table */}
          <div className="glass-card overflow-hidden rounded-2xl xl:col-span-5">
            <div className="border-b border-slate-800 px-4 py-3">
              <h2 className="font-display text-sm font-semibold text-white">
                Consistency Leaderboard ({list.length})
              </h2>
            </div>
            <div className="max-h-[680px] overflow-y-auto">
              <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
                <thead className="sticky top-0 bg-slate-900 text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5">Player</th>
                    <th className="px-2 py-2.5 text-right">Inn</th>
                    <th className="px-2 py-2.5 text-right">CV</th>
                    <th className="px-2 py-2.5 text-right">Score</th>
                    <th className="px-3 py-2.5">Trend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-200">
                  {list.map((r) => (
                    <tr
                      key={r.player}
                      onClick={() => handleSelect(r.player)}
                      className={`cursor-pointer transition ${
                        selected?.player === r.player
                          ? 'bg-emerald-500/10'
                          : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="px-3 py-2.5 font-semibold text-white">{r.player}</td>
                      <td className="px-2 py-2.5 text-right text-slate-400">{r.innings_analyzed}</td>
                      <td className="px-2 py-2.5 text-right">{r.coefficient_of_variation.toFixed(3)}</td>
                      <td className="px-2 py-2.5 text-right font-bold text-emerald-300">
                        {r.consistency_score.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${getTrendBadgeClass(r.trend)}`}>
                          {r.trend}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
