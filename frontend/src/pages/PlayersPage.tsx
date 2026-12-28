import { useEffect, useState } from 'react'
import { ArrowLeft, Search, TrendingDown, TrendingUp, Minus } from 'lucide-react'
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
import { ErrorState, LoadingState } from '../components/StateViews'
import { fetchPlayerDetail, fetchPlayers, getErrorMessage } from '../services/api'
import type { PlayerDetailResponse, PlayerSummary } from '../types'
import { formatNumber, getTierBadgeClass, getTrendBadgeClass } from '../utils/format'

interface PlayersPageProps {
  initialPlayer: string | null
  onClearInitialPlayer: () => void
}

export function PlayersPage({ initialPlayer, onClearInitialPlayer }: PlayersPageProps) {
  const [players, setPlayers] = useState<PlayerSummary[]>([])
  const [total, setTotal] = useState(0)
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState('runs')
  const [minInnings, setMinInnings] = useState(1)
  const [rowLimit, setRowLimit] = useState(80)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [selectedName, setSelectedName] = useState<string | null>(initialPlayer)
  const [detail, setDetail] = useState<PlayerDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  useEffect(() => {
    if (initialPlayer) {
      setSelectedName(initialPlayer)
      onClearInitialPlayer()
    }
  }, [initialPlayer])

  const loadPlayers = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchPlayers({
        search,
        sort_by: sortBy,
        min_innings: minInnings,
        order: 'desc',
        limit: rowLimit,
      })
      setPlayers(res.players)
      setTotal(res.total)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const timer = setTimeout(loadPlayers, 200)
    return () => clearTimeout(timer)
  }, [search, sortBy, minInnings, rowLimit])

  useEffect(() => {
    if (!selectedName) {
      setDetail(null)
      return
    }
    const loadDetail = async () => {
      setDetailLoading(true)
      try {
        const res = await fetchPlayerDetail(selectedName)
        setDetail(res)
      } catch (err) {
        setError(getErrorMessage(err))
      } finally {
        setDetailLoading(false)
      }
    }
    loadDetail()
  }, [selectedName])

  if (selectedName) {
    if (detailLoading) return <LoadingState message={`Loading ${selectedName}'s profile...`} />
    if (!detail) return <ErrorState message={error || 'Player not found.'} onRetry={() => setSelectedName(null)} />

    const { stats, season_breakdown, recent_matches, consistency } = detail
    const TrendIcon =
      consistency?.trend === 'Improving'
        ? TrendingUp
        : consistency?.trend === 'Declining'
          ? TrendingDown
          : Minus

    return (
      <div className="space-y-6">
        <button
          onClick={() => setSelectedName(null)}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Players List
        </button>

        <div className="glass-card rounded-2xl p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl font-bold text-white">{stats.player}</h1>
              <p className="mt-1 text-sm text-slate-400">
                Primary Team: <span className="text-slate-200">{stats.primary_team}</span> ·{' '}
                {stats.seasons_played > 0 ? `${stats.seasons_played} seasons` : `${stats.matches} matches`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {stats.cluster_label && (
                <span className="rounded-full border border-sky-500/30 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-300">
                  {stats.cluster_label}
                </span>
              )}
              {consistency && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold ${getTrendBadgeClass(
                    consistency.trend
                  )}`}
                >
                  <TrendIcon className="h-3.5 w-3.5" />
                  {consistency.trend}
                </span>
              )}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {[
              ['Runs', formatNumber(stats.runs)],
              ['Matches', formatNumber(stats.matches)],
              ['Innings', formatNumber(stats.innings)],
              ['Average', formatNumber(stats.batting_average, 2)],
              ['Strike Rate', formatNumber(stats.strike_rate, 2)],
              ['High Score', formatNumber(stats.highest_score)],
              ['50s / 100s', `${stats.fifties} / ${stats.hundreds}`],
              ['Boundary %', `${stats.boundary_pct}%`],
            ].map(([label, val]) => (
              <div
                key={label}
                className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-center"
              >
                <p className="text-[11px] uppercase tracking-wider text-slate-400">{label}</p>
                <p className="font-display mt-1 text-lg font-bold text-white">{val}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="glass-card rounded-2xl p-5">
            <h2 className="font-display text-base font-semibold text-white">Season-by-Season Runs</h2>
            <p className="mb-4 text-xs text-slate-400">Historical run accumulation</p>
            {season_breakdown.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={season_breakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="season" stroke="#64748b" fontSize={12} />
                    <YAxis stroke="#64748b" fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: 12,
                      }}
                    />
                    <Bar dataKey="runs" fill="#10b981" radius={[6, 6, 0, 0]} name="Runs" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-12 text-center text-sm text-slate-400">
                Season breakdown requires match-wise dataset.
              </p>
            )}
          </div>

          <div className="glass-card rounded-2xl p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Consistency & Rolling Form
                </h2>
                <p className="text-xs text-slate-400">Match-wise runs vs 5-innings rolling average</p>
              </div>
              {consistency && (
                <span
                  className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${getTierBadgeClass(
                    consistency.consistency_tier
                  )}`}
                >
                  Score: {consistency.consistency_score} ({consistency.consistency_tier})
                </span>
              )}
            </div>
            {consistency && consistency.rolling_series.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={consistency.rolling_series}>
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
                    <Line
                      type="monotone"
                      dataKey="runs"
                      stroke="#64748b"
                      dot={{ r: 2 }}
                      strokeWidth={1}
                      name="Match Runs"
                    />
                    <Line
                      type="monotone"
                      dataKey="rolling_avg"
                      stroke="#f59e0b"
                      dot={false}
                      strokeWidth={2.5}
                      name="5-Inn Rolling Avg"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-12 text-center text-sm text-slate-400">
                Match-wise consistency requires match-level batting logs.
              </p>
            )}
          </div>
        </div>

        {/* Recent Matches Table */}
        {recent_matches.length > 0 && (
          <div className="glass-card rounded-2xl p-5">
            <h2 className="font-display mb-3 text-base font-semibold text-white">
              Recent Match-Wise Innings
            </h2>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
                <thead className="text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Season</th>
                    <th className="px-3 py-2">Opponent</th>
                    <th className="px-3 py-2 text-right">Runs</th>
                    <th className="px-3 py-2 text-right">Balls</th>
                    <th className="px-3 py-2 text-right">SR</th>
                    <th className="px-3 py-2 text-right">4s / 6s</th>
                    <th className="px-3 py-2 text-right">5-Inn Avg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-200">
                  {recent_matches.map((m) => (
                    <tr key={`${m.match_id}-${m.date}`} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2 text-slate-400">{m.date}</td>
                      <td className="px-3 py-2">{m.season}</td>
                      <td className="px-3 py-2">{m.opponent}</td>
                      <td className="px-3 py-2 text-right font-semibold text-emerald-300">
                        {m.runs}{m.dismissed === 0 ? '*' : ''}
                      </td>
                      <td className="px-3 py-2 text-right">{m.balls_faced}</td>
                      <td className="px-3 py-2 text-right">{m.strike_rate}</td>
                      <td className="px-3 py-2 text-right">{m.fours} / {m.sixes}</td>
                      <td className="px-3 py-2 text-right text-amber-300">{m.rolling_avg_5}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Player Performance Analysis</h1>
        <p className="text-sm text-slate-400">
          Search, sort, and inspect historical batting statistics for {formatNumber(total)} players.
        </p>
      </div>

      {/* Filters */}
      <div className="glass-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search player or team..."
            className="w-full rounded-xl border border-slate-700 bg-slate-900 py-2 pl-9 pr-4 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none"
        >
          <option value="runs">Sort: Runs</option>
          <option value="batting_average">Sort: Batting Avg</option>
          <option value="strike_rate">Sort: Strike Rate</option>
          <option value="innings">Sort: Innings</option>
          <option value="boundary_pct">Sort: Boundary %</option>
          <option value="sixes">Sort: Sixes</option>
        </select>
        <select
          value={minInnings}
          onChange={(e) => setMinInnings(Number(e.target.value))}
          className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none"
        >
          <option value={1}>All Innings</option>
          <option value={10}>10+ Innings</option>
          <option value={25}>25+ Innings</option>
          <option value={50}>50+ Innings</option>
        </select>
      </div>

      {error && <ErrorState message={error} onRetry={loadPlayers} />}

      {loading ? (
        <LoadingState message="Searching player records..." />
      ) : (
        <div className="glass-card overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
              <thead className="bg-slate-900/80 text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Player</th>
                  <th className="px-3 py-3 font-medium">Team</th>
                  <th className="px-3 py-3 text-right font-medium">Inn</th>
                  <th className="px-3 py-3 text-right font-medium">Runs</th>
                  <th className="px-3 py-3 text-right font-medium">Avg</th>
                  <th className="px-3 py-3 text-right font-medium">SR</th>
                  <th className="px-3 py-3 text-right font-medium">HS</th>
                  <th className="px-3 py-3 font-medium">ML Role</th>
                  <th className="px-3 py-3 text-right font-medium">Consistency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-200">
                {players.map((p) => (
                  <tr
                    key={p.player}
                    onClick={() => setSelectedName(p.player)}
                    className="cursor-pointer transition hover:bg-slate-800/50"
                  >
                    <td className="px-4 py-3 font-semibold text-white">{p.player}</td>
                    <td className="px-3 py-3 text-slate-400">{p.primary_team}</td>
                    <td className="px-3 py-3 text-right">{p.innings}</td>
                    <td className="px-3 py-3 text-right font-semibold text-emerald-300">
                      {formatNumber(p.runs)}
                    </td>
                    <td className="px-3 py-3 text-right">{formatNumber(p.batting_average, 2)}</td>
                    <td className="px-3 py-3 text-right">{formatNumber(p.strike_rate, 2)}</td>
                    <td className="px-3 py-3 text-right">{p.highest_score}</td>
                    <td className="px-3 py-3">
                      {p.cluster_label ? (
                        <span className="whitespace-nowrap rounded-full border border-sky-500/20 bg-sky-500/10 px-2.5 py-0.5 text-[11px] text-sky-300">
                          {p.cluster_label}
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-amber-300">
                      {p.consistency_score !== null ? formatNumber(p.consistency_score, 1) : '—'}
                    </td>
                  </tr>
                ))}
                {players.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                      No players matched your filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {total > players.length && (
            <div className="flex items-center justify-between border-t border-slate-800 bg-slate-900/50 px-4 py-3 text-xs text-slate-400">
              <span>
                Showing top <strong className="text-slate-200">{players.length}</strong> of{' '}
                <strong className="text-slate-200">{formatNumber(total)}</strong> players
              </span>
              <button
                onClick={() => setRowLimit((prev) => Math.min(1000, prev + 150))}
                className="font-medium text-emerald-400 hover:underline"
              >
                Load more players →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
