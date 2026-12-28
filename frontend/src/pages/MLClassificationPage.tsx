import { useEffect, useState } from 'react'
import { Cpu, Download, Play } from 'lucide-react'
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews'
import {
  downloadClassificationReport,
  fetchMLResults,
  getErrorMessage,
  trainMLModel,
} from '../services/api'
import type { MLTrainingResponse } from '../types'
import { CLUSTER_COLORS, formatNumber } from '../utils/format'

const FEATURE_OPTIONS = [
  { key: 'batting_average', label: 'Batting Average' },
  { key: 'strike_rate', label: 'Strike Rate' },
  { key: 'boundary_pct', label: 'Boundary %' },
  { key: 'dot_ball_pct', label: 'Dot Ball %' },
  { key: 'runs_per_innings', label: 'Runs per Innings' },
  { key: 'runs', label: 'Total Runs' },
]

export function MLClassificationPage({ refreshToken }: { refreshToken: number }) {
  const [result, setResult] = useState<MLTrainingResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [training, setTraining] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [nClusters, setNClusters] = useState(4)
  const [minInnings, setMinInnings] = useState(10)
  const [features, setFeatures] = useState<string[]>([
    'batting_average',
    'strike_rate',
    'boundary_pct',
    'dot_ball_pct',
    'runs_per_innings',
  ])
  const [activeCluster, setActiveCluster] = useState<number | 'all'>('all')
  const [showAllRows, setShowAllRows] = useState(false)

  const loadResults = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchMLResults()
      setResult(data)
      setNClusters(data.n_clusters)
      setMinInnings(data.min_innings)
      if (data.features_used?.length >= 2) {
        setFeatures(data.features_used)
      }
    } catch (err) {
      setResult(null)
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadResults()
  }, [refreshToken])

  const toggleFeature = (key: string) => {
    if (features.includes(key)) {
      if (features.length <= 2) return
      setFeatures(features.filter((f) => f !== key))
    } else {
      setFeatures([...features, key])
    }
  }

  const handleTrain = async () => {
    setTraining(true)
    setError(null)
    try {
      const data = await trainMLModel({
        n_clusters: nClusters,
        min_innings: minInnings,
        features,
      })
      setResult(data)
      setActiveCluster('all')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setTraining(false)
    }
  }

  const filteredPlayers =
    result?.players.filter((p) =>
      activeCluster === 'all' ? true : p.cluster_id === activeCluster
    ) || []

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Machine Learning Role Classification
          </h1>
          <p className="text-sm text-slate-400">
            K-Means Clustering with StandardScaler normalization and Silhouette Score evaluation.
          </p>
        </div>
        {result && (
          <button
            onClick={downloadClassificationReport}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-emerald-500/40"
          >
            <Download className="h-4 w-4" /> Export CSV
          </button>
        )}
      </div>

      {/* Controls */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="text-xs font-medium text-slate-400">
              Number of Clusters (k): <span className="text-emerald-400 font-bold">{nClusters}</span>
            </label>
            <input
              type="range"
              min={2}
              max={7}
              value={nClusters}
              onChange={(e) => setNClusters(Number(e.target.value))}
              className="mt-2 w-full accent-emerald-500"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-400">
              Minimum Innings Filter
            </label>
            <select
              value={minInnings}
              onChange={(e) => setMinInnings(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value={5}>5+ Innings</option>
              <option value={10}>10+ Innings</option>
              <option value={15}>15+ Innings</option>
              <option value={25}>25+ Innings</option>
              <option value={40}>40+ Innings</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              onClick={handleTrain}
              disabled={training}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {training ? <Cpu className="h-4 w-4 animate-pulse" /> : <Play className="h-4 w-4" />}
              {training ? 'Training K-Means...' : 'Train & Classify Players'}
            </button>
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-slate-400">
            Selected Numerical Features (min 2):
          </p>
          <div className="flex flex-wrap gap-2">
            {FEATURE_OPTIONS.map((opt) => {
              const active = features.includes(opt.key)
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => toggleFeature(opt.key)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                    active
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={handleTrain} />}

      {loading ? (
        <LoadingState message="Loading ML classification results..." />
      ) : !result ? (
        <EmptyState
          title="No Trained Model Yet"
          description="Click Train & Classify Players above to run K-Means clustering on the active cricket dataset."
          actionLabel="Train Model"
          onAction={handleTrain}
        />
      ) : (
        <>
          {/* Evaluation metrics */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="glass-card rounded-2xl p-4">
              <p className="text-xs text-slate-400">Silhouette Score</p>
              <p className="font-display mt-1 text-2xl font-bold text-emerald-400">
                {result.silhouette_score !== null ? result.silhouette_score.toFixed(4) : 'N/A'}
              </p>
              <p className="text-[11px] text-slate-500">Range: -1 to +1 (higher = tighter clusters)</p>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <p className="text-xs text-slate-400">Inertia (WCSS)</p>
              <p className="font-display mt-1 text-2xl font-bold text-white">
                {formatNumber(result.inertia, 1)}
              </p>
              <p className="text-[11px] text-slate-500">Within-cluster sum of squares</p>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <p className="text-xs text-slate-400">Players Classified</p>
              <p className="font-display mt-1 text-2xl font-bold text-sky-400">
                {result.total_clustered_players}
              </p>
              <p className="text-[11px] text-slate-500">Min {result.min_innings} innings</p>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <p className="text-xs text-slate-400">Active Clusters (k)</p>
              <p className="font-display mt-1 text-2xl font-bold text-amber-400">
                {result.n_clusters}
              </p>
              <p className="text-[11px] text-slate-500">{result.features_used.length} scaled features</p>
            </div>
          </div>

          {/* Cluster cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {result.cluster_summaries.map((c, idx) => (
              <button
                key={c.cluster_id}
                type="button"
                onClick={() =>
                  setActiveCluster(activeCluster === c.cluster_id ? 'all' : c.cluster_id)
                }
                className={`glass-card rounded-2xl p-4 text-left transition ${
                  activeCluster === c.cluster_id
                    ? 'ring-2 ring-emerald-400'
                    : 'hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: CLUSTER_COLORS[idx % CLUSTER_COLORS.length] }}
                  />
                  <span className="text-xs font-semibold text-slate-400">{c.count} players</span>
                </div>
                <h3 className="font-display mt-2 text-sm font-bold text-white">{c.label}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{c.description}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg bg-slate-900/60 p-2">
                    <span className="text-slate-500">Avg</span>
                    <p className="font-semibold text-slate-200">{c.avg_batting_average}</p>
                  </div>
                  <div className="rounded-lg bg-slate-900/60 p-2">
                    <span className="text-slate-500">SR</span>
                    <p className="font-semibold text-slate-200">{c.avg_strike_rate}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>

          {/* Scatter & Elbow charts */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="glass-card rounded-2xl p-5">
              <h2 className="font-display text-base font-semibold text-white">
                Cluster Scatter: Batting Average vs Strike Rate
              </h2>
              <p className="mb-4 text-xs text-slate-400">
                Bubble size reflects total runs scored
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 10, right: 16, bottom: 10, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis type="number" dataKey="batting_average" name="Avg" stroke="#64748b" fontSize={12} />
                    <YAxis type="number" dataKey="strike_rate" name="SR" stroke="#64748b" fontSize={12} />
                    <ZAxis type="number" dataKey="runs" range={[30, 260]} name="Runs" />
                    <Tooltip
                      cursor={{ strokeDasharray: '3 3' }}
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null
                        const p = payload[0].payload as MLTrainingResponse['players'][number]
                        return (
                          <div className="rounded-xl border border-slate-700 bg-slate-900/95 px-3.5 py-2.5 text-xs shadow-xl">
                            <p className="font-display font-bold text-white">{p.player}</p>
                            <p
                              className="mt-0.5 text-[11px] font-medium"
                              style={{ color: CLUSTER_COLORS[p.cluster_id % CLUSTER_COLORS.length] }}
                            >
                              {p.cluster_label}
                            </p>
                            <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-slate-300">
                              <span>Avg: <strong className="text-white">{p.batting_average.toFixed(2)}</strong></span>
                              <span>SR: <strong className="text-white">{p.strike_rate.toFixed(2)}</strong></span>
                              <span>Runs: <strong className="text-emerald-300">{formatNumber(p.runs)}</strong></span>
                              <span>Inn: <strong className="text-white">{p.innings}</strong></span>
                            </div>
                          </div>
                        )
                      }}
                    />
                    <Scatter name="Players" data={filteredPlayers}>
                      {filteredPlayers.map((entry, idx) => (
                        <Cell
                          key={`${entry.player}-${idx}`}
                          fill={CLUSTER_COLORS[entry.cluster_id % CLUSTER_COLORS.length]}
                          fillOpacity={0.85}
                        />
                      ))}
                    </Scatter>
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card rounded-2xl p-5">
              <h2 className="font-display text-base font-semibold text-white">
                Elbow Curve (Inertia & Silhouette)
              </h2>
              <p className="mb-4 text-xs text-slate-400">
                Evaluating optimal cluster count k = 2..8
              </p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={result.elbow_data}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="k" stroke="#64748b" fontSize={12} />
                    <YAxis yAxisId="left" stroke="#38bdf8" fontSize={12} />
                    <YAxis yAxisId="right" orientation="right" stroke="#10b981" fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: 12,
                      }}
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="inertia"
                      stroke="#38bdf8"
                      strokeWidth={2.5}
                      name="Inertia"
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="silhouette"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      name="Silhouette"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Classified Players Table */}
          <div className="glass-card overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-5 py-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Classified Players ({filteredPlayers.length})
                </h2>
                {filteredPlayers.length > 60 && !showAllRows && (
                  <p className="text-[11px] text-slate-400">
                    Showing top 60 of {filteredPlayers.length} players
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3">
                {filteredPlayers.length > 60 && (
                  <button
                    onClick={() => setShowAllRows((prev) => !prev)}
                    className="text-xs font-medium text-sky-400 hover:underline"
                  >
                    {showAllRows ? 'Show top 60' : `Show all ${filteredPlayers.length}`}
                  </button>
                )}
                {activeCluster !== 'all' && (
                  <button
                    onClick={() => setActiveCluster('all')}
                    className="text-xs font-medium text-emerald-400 hover:underline"
                  >
                    Show all clusters
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
                <thead className="bg-slate-900/80 text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Player</th>
                    <th className="px-3 py-2.5">Cluster Role</th>
                    <th className="px-3 py-2.5 text-right">Inn</th>
                    <th className="px-3 py-2.5 text-right">Runs</th>
                    <th className="px-3 py-2.5 text-right">Avg</th>
                    <th className="px-3 py-2.5 text-right">SR</th>
                    <th className="px-3 py-2.5 text-right">Boundary %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-200">
                  {(showAllRows ? filteredPlayers : filteredPlayers.slice(0, 60)).map((p) => (
                    <tr key={p.player} className="hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-semibold text-white">{p.player}</td>
                      <td className="px-3 py-2.5">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                          style={{
                            backgroundColor: `${CLUSTER_COLORS[p.cluster_id % CLUSTER_COLORS.length]}22`,
                            color: CLUSTER_COLORS[p.cluster_id % CLUSTER_COLORS.length],
                          }}
                        >
                          {p.cluster_label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">{p.innings}</td>
                      <td className="px-3 py-2.5 text-right font-semibold">{formatNumber(p.runs)}</td>
                      <td className="px-3 py-2.5 text-right">{p.batting_average.toFixed(2)}</td>
                      <td className="px-3 py-2.5 text-right">{p.strike_rate.toFixed(2)}</td>
                      <td className="px-3 py-2.5 text-right">{p.boundary_pct.toFixed(2)}%</td>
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
