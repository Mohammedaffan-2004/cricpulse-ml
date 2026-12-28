import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import * as api from '../services/api'

vi.mock('../services/api', async () => {
  const actual = await vi.importActual<typeof import('../services/api')>('../services/api')
  return {
    ...actual,
    fetchHealth: vi.fn(),
    fetchDashboardSummary: vi.fn(),
    fetchDatasetInfo: vi.fn(),
    fetchPlayers: vi.fn(),
    fetchMLResults: vi.fn(),
    fetchConsistencyList: vi.fn(),
    validateDatasetFile: vi.fn(),
  }
})

const mockHealth = {
  status: 'ok',
  service: 'CricPulse ML API',
  version: '1.0.0',
  dataset_loaded: true,
  dataset_name: 'Cricsheet IPL T20 Batting Dataset',
  has_match_logs: true,
  total_players: 650,
  total_matches: 1244,
}

const mockDashboard = {
  dataset_name: 'Cricsheet IPL T20 Batting Dataset',
  dataset_type: 'match_wise',
  has_match_logs: true,
  total_players: 650,
  total_matches: 1244,
  total_runs: 345000,
  total_fours: 30000,
  total_sixes: 13000,
  average_strike_rate: 128.4,
  highest_run_scorer: {
    player: 'V Kohli',
    value: 8004,
    secondary_label: 'Avg',
    secondary_value: 38.6,
    matches: 252,
  },
  best_batting_average: {
    player: 'KL Rahul',
    value: 45.4,
    secondary_label: 'Runs',
    secondary_value: 4683,
    matches: 132,
  },
  best_strike_rate: {
    player: 'AD Russell',
    value: 174.9,
    secondary_label: 'Runs',
    secondary_value: 2484,
    matches: 127,
  },
  top_run_scorers: [
    { player: 'V Kohli', runs: 8004, batting_average: 38.6, strike_rate: 131.9, innings: 244 },
  ],
  season_runs_trend: [{ season: '2024', runs: 25000, matches: 74, strike_rate: 145.2 }],
  strike_rate_distribution: [{ range: '125-140', players: 80 }],
  cluster_distribution: [
    { cluster_id: 0, label: 'Elite Match-Winners', count: 25, avg_strike_rate: 138, avg_batting_average: 36 },
  ],
  ml_trained: true,
}

describe('CricPulse ML Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.fetchHealth).mockResolvedValue(mockHealth)
    vi.mocked(api.fetchDashboardSummary).mockResolvedValue(mockDashboard)
    vi.mocked(api.fetchDatasetInfo).mockResolvedValue({
      dataset_name: mockHealth.dataset_name,
      dataset_type: 'match_wise',
      source: 'Cricsheet Official CSV2',
      total_players: 650,
      total_matches: 1244,
      total_match_records: 18500,
      seasons: ['2008', '2024'],
      columns: ['player', 'runs', 'batting_average', 'strike_rate'],
      has_match_logs: true,
      last_updated: '2026-01-01T00:00:00Z',
    })
    vi.mocked(api.fetchPlayers).mockResolvedValue({ total: 0, players: [] })
    vi.mocked(api.fetchMLResults).mockRejectedValue(new Error('Not trained'))
    vi.mocked(api.fetchConsistencyList).mockResolvedValue([])
  })

  it('renders dashboard KPI cards from API response', async () => {
    render(<App />)
    await waitFor(() => {
      expect(screen.getByText('Performance Overview')).toBeInTheDocument()
    })
    expect(screen.getByText('650')).toBeInTheDocument()
    expect(screen.getByText('1,244')).toBeInTheDocument()
    expect(screen.getByText('8,004')).toBeInTheDocument()
    expect(screen.getByText(/V Kohli/)).toBeInTheDocument()
  })

  it('navigates across sidebar modules', async () => {
    const user = userEvent.setup()
    render(<App />)
    await waitFor(() => {
      expect(screen.getByText('Performance Overview')).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: /Dataset Management/i }))
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Dataset Management/i })).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: /Reports & Export/i }))
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Reports & CSV Export/i })).toBeInTheDocument()
    })
  })

  it('handles dashboard API error gracefully with retry button', async () => {
    vi.mocked(api.fetchDashboardSummary).mockRejectedValueOnce(new Error('Network unavailable'))
    render(<App />)
    await waitFor(() => {
      expect(screen.getByText(/Something went wrong/i)).toBeInTheDocument()
    })
    expect(screen.getByText(/Network unavailable/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Try Again/i })).toBeInTheDocument()
  })

  it('validates uploaded CSV on Dataset Management page', async () => {
    const user = userEvent.setup()
    vi.mocked(api.validateDatasetFile).mockResolvedValue({
      filename: 'test.csv',
      is_valid: true,
      dataset_type: 'aggregate',
      row_count: 5,
      column_count: 4,
      columns: ['player', 'matches', 'runs', 'balls_faced'],
      missing_required_columns: [],
      missing_values: {},
      total_missing_cells: 0,
      duplicate_rows: 0,
      warnings: [],
      errors: [],
      preview: [{ player: 'Sample Player', matches: 10, runs: 300, balls_faced: 220 }],
    })

    render(<App />)
    await waitFor(() => {
      expect(screen.getByText('Performance Overview')).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: /Dataset Management/i }))
    await waitFor(() => {
      expect(screen.getByText('Upload Cricket CSV')).toBeInTheDocument()
    })

    const file = new File(['player,matches,runs,balls_faced\nSample Player,10,300,220'], 'test.csv', {
      type: 'text/csv',
    })
    const input = document.querySelector('#csv-upload-input') as HTMLInputElement
    await user.upload(input, file)
    await user.click(screen.getByRole('button', { name: /Validate & Preview/i }))

    await waitFor(() => {
      expect(screen.getByText(/Validation Report: test\.csv/i)).toBeInTheDocument()
    })
    expect(screen.getByText('Valid CSV')).toBeInTheDocument()
  })
})
