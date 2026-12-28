import { useEffect, useState } from 'react'
import { Menu } from 'lucide-react'
import { Sidebar } from './layout/Sidebar'
import { ComparePage } from './pages/ComparePage'
import { ConsistencyPage } from './pages/ConsistencyPage'
import { DashboardPage } from './pages/DashboardPage'
import { DatasetPage } from './pages/DatasetPage'
import { MLClassificationPage } from './pages/MLClassificationPage'
import { PlayersPage } from './pages/PlayersPage'
import { ReportsPage } from './pages/ReportsPage'
import { fetchHealth } from './services/api'
import type { HealthResponse, PageKey } from './types'

export function App() {
  const [activePage, setActivePage] = useState<PageKey>('dashboard')
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [selectedPlayer, setSelectedPlayer] = useState<string | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)

  const refreshHealth = () => {
    fetchHealth()
      .then(setHealth)
      .catch(() => setHealth(null))
  }

  useEffect(() => {
    refreshHealth()
  }, [refreshToken])

  const handleSelectPlayer = (player: string) => {
    setSelectedPlayer(player)
    setActivePage('players')
  }

  const handleDatasetChanged = () => {
    setRefreshToken((t) => t + 1)
  }

  return (
    <div className="flex min-h-screen bg-[#070d18] text-slate-100">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        health={health}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Mobile Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-800/80 bg-[#070d18]/90 px-4 backdrop-blur-md lg:hidden">
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-display text-sm font-bold text-white">
            CricPulse <span className="text-emerald-400">ML</span>
          </span>
          <div className="w-8" />
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">
          {activePage === 'dashboard' && (
            <DashboardPage
              onNavigate={setActivePage}
              onSelectPlayer={handleSelectPlayer}
              refreshToken={refreshToken}
            />
          )}
          {activePage === 'dataset' && (
            <DatasetPage onDatasetChanged={handleDatasetChanged} />
          )}
          {activePage === 'players' && (
            <PlayersPage
              initialPlayer={selectedPlayer}
              onClearInitialPlayer={() => setSelectedPlayer(null)}
            />
          )}
          {activePage === 'compare' && <ComparePage />}
          {activePage === 'ml' && <MLClassificationPage refreshToken={refreshToken} />}
          {activePage === 'consistency' && (
            <ConsistencyPage onNavigate={setActivePage} refreshToken={refreshToken} />
          )}
          {activePage === 'reports' && <ReportsPage />}
        </main>
      </div>
    </div>
  )
}

export default App
