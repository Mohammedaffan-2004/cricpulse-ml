import axios from 'axios'
import type {
  CompareResponse,
  ConsistencyResult,
  DashboardSummary,
  DatasetInfoResponse,
  DatasetValidationReport,
  HealthResponse,
  MLTrainingResponse,
  PlayerDetailResponse,
  PlayerListResponse,
} from '../types'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 30000,
})

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail
    if (typeof detail === 'string') return detail
    if (error.message) return error.message
  }
  if (error instanceof Error) return error.message
  return 'An unexpected error occurred.'
}

export async function fetchHealth(): Promise<HealthResponse> {
  const { data } = await api.get<HealthResponse>('/health')
  return data
}

export async function fetchDatasetInfo(): Promise<DatasetInfoResponse> {
  const { data } = await api.get<DatasetInfoResponse>('/dataset/info')
  return data
}

export async function validateDatasetFile(file: File): Promise<DatasetValidationReport> {
  const formData = new FormData()
  formData.append('file', file)
  const { data } = await api.post<DatasetValidationReport>('/dataset/validate', formData)
  return data
}

export async function uploadDatasetFile(file: File): Promise<DatasetValidationReport> {
  const formData = new FormData()
  formData.append('file', file)
  const { data } = await api.post<DatasetValidationReport>('/dataset/upload', formData)
  return data
}

export async function resetDefaultDataset(): Promise<HealthResponse> {
  const { data } = await api.post<HealthResponse>('/dataset/reset')
  return data
}

export async function fetchDashboardSummary(minInnings = 10): Promise<DashboardSummary> {
  const { data } = await api.get<DashboardSummary>('/dashboard/summary', {
    params: { min_innings: minInnings },
  })
  return data
}

export async function fetchPlayers(params: {
  search?: string
  min_innings?: number
  sort_by?: string
  order?: 'asc' | 'desc'
  limit?: number
  offset?: number
}): Promise<PlayerListResponse> {
  const { data } = await api.get<PlayerListResponse>('/players', { params })
  return data
}

export async function fetchPlayerDetail(playerName: string): Promise<PlayerDetailResponse> {
  const { data } = await api.get<PlayerDetailResponse>(
    `/players/${encodeURIComponent(playerName)}`
  )
  return data
}

export async function comparePlayers(players: string[]): Promise<CompareResponse> {
  const { data } = await api.post<CompareResponse>('/compare', { players })
  return data
}

export async function trainMLModel(payload: {
  n_clusters: number
  min_innings: number
  features: string[]
}): Promise<MLTrainingResponse> {
  const { data } = await api.post<MLTrainingResponse>('/ml/train', payload)
  return data
}

export async function fetchMLResults(): Promise<MLTrainingResponse> {
  const { data } = await api.get<MLTrainingResponse>('/ml/results')
  return data
}

export async function fetchConsistencyList(params: {
  min_innings?: number
  trend?: string
  limit?: number
}): Promise<ConsistencyResult[]> {
  const { data } = await api.get<ConsistencyResult[]>('/consistency', { params })
  return data
}

export async function fetchPlayerConsistency(playerName: string): Promise<ConsistencyResult> {
  const { data } = await api.get<ConsistencyResult>(
    `/consistency/${encodeURIComponent(playerName)}`
  )
  return data
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export async function downloadPlayersReport(): Promise<void> {
  const { data } = await api.get('/reports/players.csv', { responseType: 'blob' })
  triggerBlobDownload(data, 'cricpulse_player_analysis.csv')
}

export async function downloadClassificationReport(): Promise<void> {
  const { data } = await api.get('/reports/classification.csv', { responseType: 'blob' })
  triggerBlobDownload(data, 'cricpulse_ml_classification.csv')
}

export async function downloadConsistencyReport(minInnings = 10): Promise<void> {
  const { data } = await api.get('/reports/consistency.csv', {
    params: { min_innings: minInnings },
    responseType: 'blob',
  })
  triggerBlobDownload(data, 'cricpulse_consistency_report.csv')
}

export async function downloadComparisonReport(players: string[]): Promise<void> {
  const { data } = await api.post(
    '/reports/comparison.csv',
    { players },
    { responseType: 'blob' }
  )
  triggerBlobDownload(data, 'cricpulse_player_comparison.csv')
}
