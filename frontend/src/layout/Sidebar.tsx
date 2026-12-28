import {
  Activity,
  BarChart3,
  Cpu,
  Database,
  FileDown,
  GitCompareArrows,
  LayoutDashboard,
  Users,
  X,
} from 'lucide-react'
import type { HealthResponse, PageKey } from '../types'

interface SidebarProps {
  activePage: PageKey
  onNavigate: (page: PageKey) => void
  health: HealthResponse | null
  mobileOpen: boolean
  onCloseMobile: () => void
}

const NAV_ITEMS: { key: PageKey; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'dataset', label: 'Dataset Management', icon: Database },
  { key: 'players', label: 'Player Analysis', icon: Users },
  { key: 'compare', label: 'Player Comparison', icon: GitCompareArrows },
  { key: 'ml', label: 'ML Classification', icon: Cpu },
  { key: 'consistency', label: 'Consistency Analyzer', icon: Activity },
  { key: 'reports', label: 'Reports & Export', icon: FileDown },
]

export function Sidebar({
  activePage,
  onNavigate,
  health,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-800/80 bg-[#091120] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-slate-950 shadow-lg shadow-emerald-500/20">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold tracking-tight text-white">
                CricPulse <span className="text-emerald-400">ML</span>
              </p>
              <p className="text-[10px] uppercase tracking-widest text-slate-400">
                T20 Analytics Lab
              </p>
            </div>
          </div>
          <button
            onClick={onCloseMobile}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = activePage === key
            return (
              <button
                key={key}
                onClick={() => {
                  onNavigate(key)
                  onCloseMobile()
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-emerald-400' : 'text-slate-500'}`} />
                <span>{label}</span>
              </button>
            )
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.dataset_loaded ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span className="text-xs font-medium text-slate-200">
                {health?.dataset_loaded ? 'Dataset Active' : 'No Dataset'}
              </span>
            </div>
            <p className="mt-1.5 truncate text-[11px] text-slate-400">
              {health?.dataset_name || 'API not connected'}
            </p>
            {health?.dataset_loaded && (
              <p className="mt-1 text-[11px] text-emerald-400/90">
                {health.total_players} players · {health.total_matches} matches
              </p>
            )}
          </div>
        </div>
      </aside>
    </>
  )
}
