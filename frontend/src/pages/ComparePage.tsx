import { useEffect, useState } from 'react'
import { Download, Plus, X } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews'
import {
  comparePlayers,
  downloadComparisonReport,
  fetchPlayers,
  getErrorMessage,
} from '../services/api'
import type { CompareResponse } from '../types'
import { CLUSTER_COLORS, formatNumber } from '../utils/format'

export function ComparePage() {
  const [availablePlayers, setAvailablePlayers] = useState<string[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [pickerValue, setPickerValue] = useState('')
  const [data, setData] = useState<CompareResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchPlayers({ sort_by: 'runs', limit: 200 })
      .then((res) => {
        const names = res.players.map((p) => p.player)
        setAvailablePlayers(names)
        if (names.length >= 2) {
          setSelected([names[0], names[1]])
        }
      })
      .catch((err) => setError(getErrorMessage(err)))
  }, [])

  useEffect(() => {
    if (selected.length < 2) {
      setData(null)
      return
    }
    setLoading(true)
    setError(null)
    comparePlayers(selected)
      .then(setData)
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false))
  }, [selected])

  const addPlayer = () => {
    if (!pickerValue || selected.includes(pickerValue) || selected.length >= 5) return
    setSelected([...selected, pickerValue])
    setPickerValue('')
  }

  const removePlayer = (name: string) => {
    setSelected(selected.filter((p) => p !== name))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Player Comparison</h1>
          <p className="text-sm text-slate-400">
            Compare runs, batting average, strike rate, consistency, and radar profile side by side.
          </p>
        </div>
        {selected.length >= 2 && (
          <button
            onClick={() => downloadComparisonReport(selected)}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            <Download className="h-4 w-4" /> Export Comparison CSV
          </button>
        )}
      </div>

      {/* Selector Bar */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {selected.map((name, idx) => (
            <span
              key={name}
              className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-semibold text-white"
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: CLUSTER_COLORS[idx % CLUSTER_COLORS.length] }}
              />
              {name}
              <button
                onClick={() => removePlayer(name)}
                className="text-slate-400 hover:text-rose-400"
                aria-label={`Remove ${name}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            value={pickerValue}
            onChange={(e) => setPickerValue(e.target.value)}
            className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="">Select a player to add (up to 5)...</option>
            {availablePlayers
              .filter((p) => !selected.includes(p))
              .map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
          </select>
          <button
            onClick={addPlayer}
            disabled={!pickerValue || selected.length >= 5}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" /> Add Player
          </button>
        </div>
      </div>

      {error && <ErrorState message={error} />}
      {loading && <LoadingState message="Comparing selected players..." />}

      {!loading && selected.length < 2 && (
        <EmptyState
          title="Select at least 2 players"
          description="Choose one more player from the dropdown above and click Add Player to view side-by-side charts, skill radar, and consistency metrics."
        />
      )}

      {!loading && data && (
        <>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="glass-card rounded-2xl p-5">
              <h2 className="font-display mb-1 text-base font-semibold text-white">
                Average vs Strike Rate vs Consistency
              </h2>
              <p className="mb-4 text-xs text-slate-400">Direct metric comparison</p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.players}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="player" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: 12,
                      }}
                    />
                    <Legend />
                    <Bar dataKey="batting_average" fill="#10b981" name="Batting Avg" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="strike_rate" fill="#38bdf8" name="Strike Rate" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="consistency_score" fill="#f59e0b" name="Consistency" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card rounded-2xl p-5">
              <h2 className="font-display mb-1 text-base font-semibold text-white">
                Normalized Skill Radar (0–100)
              </h2>
              <p className="mb-4 text-xs text-slate-400">Multi-dimensional batting profile</p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={data.radar_metrics}>
                    <PolarGrid stroke="#334155" />
                    <PolarAngleAxis dataKey="metric" stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: 12,
                      }}
                    />
                    <Legend />
                    {data.players.map((p, idx) => (
                      <Radar
                        key={p.player}
                        name={p.player}
                        dataKey={p.player}
                        stroke={CLUSTER_COLORS[idx % CLUSTER_COLORS.length]}
                        fill={CLUSTER_COLORS[idx % CLUSTER_COLORS.length]}
                        fillOpacity={0.2}
                      />
                    ))}
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="glass-card overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
                <thead className="bg-slate-900/80 text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Player</th>
                    <th className="px-3 py-3 text-right">Matches</th>
                    <th className="px-3 py-3 text-right">Runs</th>
                    <th className="px-3 py-3 text-right">Avg</th>
                    <th className="px-3 py-3 text-right">Strike Rate</th>
                    <th className="px-3 py-3 text-right">Boundary %</th>
                    <th className="px-3 py-3 text-right">50s / 100s</th>
                    <th className="px-3 py-3 text-right">Consistency</th>
                    <th className="px-3 py-3">Trend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-200">
                  {data.players.map((p) => (
                    <tr key={p.player}>
                      <td className="px-4 py-3 font-semibold text-white">{p.player}</td>
                      <td className="px-3 py-3 text-right">{p.matches}</td>
                      <td className="px-3 py-3 text-right font-semibold text-emerald-300">
                        {formatNumber(p.runs)}
                      </td>
                      <td className="px-3 py-3 text-right">{formatNumber(p.batting_average, 2)}</td>
                      <td className="px-3 py-3 text-right">{formatNumber(p.strike_rate, 2)}</td>
                      <td className="px-3 py-3 text-right">{formatNumber(p.boundary_pct, 2)}%</td>
                      <td className="px-3 py-3 text-right">{p.fifties} / {p.hundreds}</td>
                      <td className="px-3 py-3 text-right font-semibold text-amber-300">
                        {p.consistency_score !== null ? formatNumber(p.consistency_score, 1) : '—'}
                      </td>
                      <td className="px-3 py-3">{p.trend || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
