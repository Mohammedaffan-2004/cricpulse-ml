import { useEffect, useState } from 'react'
import { Flame, Target, Trophy, Users, Zap } from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { KpiCard } from '../components/KpiCard'
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews'
import { fetchDashboardSummary, getErrorMessage } from '../services/api'
import type { DashboardSummary, PageKey } from '../types'
import { CLUSTER_COLORS, formatNumber } from '../utils/format'

interface DashboardPageProps {
  onNavigate: (page: PageKey) => void
  onSelectPlayer: (player: string) => void
  refreshToken: number
}

export function DashboardPage({ onNavigate, onSelectPlayer, refreshToken }: DashboardPageProps) {
  const [data, setData] = useState<DashboardSummary | null>(null)
  const [minInnings, setMinInnings] = useState(10)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const summary = await fetchDashboardSummary(minInnings)
      setData(summary)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [minInnings, refreshToken])

  if (loading) return <LoadingState message="Loading dashboard analytics..." />
  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data) {
    return (
      <EmptyState
        title="No Dataset Loaded"
        description="Upload a cricket batting CSV dataset to unlock analytics, clustering, and consistency scoring."
        actionLabel="Go to Dataset Management"
        onAction={() => onNavigate('dataset')}
      />
    )
  }

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Performance Overview</h1>
          <p className="text-sm text-slate-400">
            {data.dataset_name} ·{' '}
            <span className="text-emerald-400">
              {data.has_match_logs ? 'Match-wise Data' : 'Aggregate Data'}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="dash-min-inn" className="text-xs font-medium text-slate-400">
            Min Innings (Avg/SR):
          </label>
          <select
            id="dash-min-inn"
            value={minInnings}
            onChange={(e) => setMinInnings(Number(e.target.value))}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value={5}>5+</option>
            <option value={10}>10+</option>
            <option value={20}>20+</option>
            <option value={30}>30+</option>
            <option value={50}>50+</option>
          </select>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          title="Total Players"
          value={formatNumber(data.total_players)}
          subtitle={`${formatNumber(data.total_runs)} total runs`}
          icon={<Users className="h-5 w-5" />}
          accent="sky"
        />
        <KpiCard
          title="Total Matches"
          value={formatNumber(data.total_matches)}
          subtitle={`${formatNumber(data.total_fours)} 4s · ${formatNumber(data.total_sixes)} 6s`}
          icon={<Trophy className="h-5 w-5" />}
          accent="emerald"
        />
        <KpiCard
          title="Highest Run Scorer"
          value={data.highest_run_scorer ? formatNumber(data.highest_run_scorer.value) : '—'}
          subtitle={
            data.highest_run_scorer
              ? `${data.highest_run_scorer.player} (${data.highest_run_scorer.matches} mat)`
              : undefined
          }
          icon={<Flame className="h-5 w-5" />}
          accent="amber"
        />
        <KpiCard
          title="Best Batting Avg"
          value={data.best_batting_average ? formatNumber(data.best_batting_average.value, 2) : '—'}
          subtitle={
            data.best_batting_average
              ? `${data.best_batting_average.player} (${minInnings}+ inn)`
              : undefined
          }
          icon={<Target className="h-5 w-5" />}
          accent="emerald"
        />
        <KpiCard
          title="Best Strike Rate"
          value={data.best_strike_rate ? formatNumber(data.best_strike_rate.value, 2) : '—'}
          subtitle={
            data.best_strike_rate
              ? `${data.best_strike_rate.player} (${minInnings}+ inn)`
              : undefined
          }
          icon={<Zap className="h-5 w-5" />}
          accent="rose"
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="glass-card rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Top 10 Run Scorers
              </h2>
              <p className="text-xs text-slate-400">Click a bar to inspect player profile</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.top_run_scorers}
                layout="vertical"
                margin={{ top: 0, right: 20, left: 20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                <XAxis type="number" stroke="#64748b" fontSize={12} />
                <YAxis
                  type="category"
                  dataKey="player"
                  stroke="#94a3b8"
                  fontSize={11}
                  width={100}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: 12,
                    color: '#f1f5f9',
                  }}
                />
                <Bar
                  dataKey="runs"
                  fill="#10b981"
                  radius={[0, 6, 6, 0]}
                  cursor="pointer"
                  onClick={(entry) => {
                    if (entry?.player) onSelectPlayer(String(entry.player))
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-white">
              {data.season_runs_trend.length > 0
                ? 'Season Scoring Trend'
                : 'Strike Rate Distribution'}
            </h2>
            <p className="text-xs text-slate-400">
              {data.season_runs_trend.length > 0
                ? 'Aggregate runs and scoring tempo across seasons'
                : `Distribution of player strike rates (${minInnings}+ innings)`}
            </p>
          </div>
          <div className="h-72">
            {data.season_runs_trend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.season_runs_trend} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="runsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="season" stroke="#64748b" fontSize={12} />
                  <YAxis stroke="#64748b" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: 12,
                      color: '#f1f5f9',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="runs"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    fill="url(#runsFill)"
                    name="Total Runs"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.strike_rate_distribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="range" stroke="#64748b" fontSize={12} />
                  <YAxis stroke="#64748b" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: 12,
                    }}
                  />
                  <Bar dataKey="players" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="glass-card rounded-2xl p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-white">
              Strike Rate Distribution
            </h2>
            <p className="text-xs text-slate-400">
              Qualified batters ({minInnings}+ innings) · Mean SR: {data.average_strike_rate}
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.strike_rate_distribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="range" stroke="#64748b" fontSize={12} />
                <YAxis stroke="#64748b" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: 12,
                  }}
                />
                <Bar dataKey="players" fill="#f59e0b" radius={[6, 6, 0, 0]} name="Players" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                ML Role Classification Breakdown
              </h2>
              <p className="text-xs text-slate-400">
                K-Means statistical player groups
              </p>
            </div>
            <button
              onClick={() => onNavigate('ml')}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
            >
              Configure ML →
            </button>
          </div>
          {data.cluster_distribution.length > 0 ? (
            <div className="grid h-64 grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.cluster_distribution}
                    dataKey="count"
                    nameKey="label"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {data.cluster_distribution.map((entry, idx) => (
                      <Cell key={entry.cluster_id} fill={CLUSTER_COLORS[idx % CLUSTER_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2.5">
                {data.cluster_distribution.map((c, idx) => (
                  <div key={c.cluster_id} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: CLUSTER_COLORS[idx % CLUSTER_COLORS.length] }}
                      />
                      <span className="truncate text-slate-200">{c.label}</span>
                    </div>
                    <span className="font-semibold text-slate-400">{c.count}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              Train the K-Means model to view cluster distribution.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
