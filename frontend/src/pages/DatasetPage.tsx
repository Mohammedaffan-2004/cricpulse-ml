import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCw,
  Upload,
  XCircle,
} from 'lucide-react'
import { ErrorState, LoadingState } from '../components/StateViews'
import {
  fetchDatasetInfo,
  getErrorMessage,
  resetDefaultDataset,
  uploadDatasetFile,
  validateDatasetFile,
} from '../services/api'
import type { DatasetInfoResponse, DatasetValidationReport } from '../types'
import { formatNumber } from '../utils/format'

interface DatasetPageProps {
  onDatasetChanged: () => void
}

export function DatasetPage({ onDatasetChanged }: DatasetPageProps) {
  const [info, setInfo] = useState<DatasetInfoResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [report, setReport] = useState<DatasetValidationReport | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const loadInfo = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchDatasetInfo()
      setInfo(data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadInfo()
  }, [])

  const handleFileChange = (file: File | null) => {
    setSelectedFile(file)
    setReport(null)
    setMessage(null)
  }

  const handleValidate = async () => {
    if (!selectedFile) return
    setBusy(true)
    setMessage(null)
    setError(null)
    try {
      const res = await validateDatasetFile(selectedFile)
      setReport(res)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const handleUpload = async () => {
    if (!selectedFile) return
    setBusy(true)
    setMessage(null)
    setError(null)
    try {
      const res = await uploadDatasetFile(selectedFile)
      setReport(res)
      if (res.is_valid) {
        setMessage(`Successfully loaded "${res.filename}" (${res.dataset_type} format).`)
        await loadInfo()
        onDatasetChanged()
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const handleReset = async () => {
    setBusy(true)
    setMessage(null)
    setError(null)
    try {
      await resetDefaultDataset()
      setMessage('Restored default genuine Cricsheet IPL T20 dataset.')
      setReport(null)
      setSelectedFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      await loadInfo()
      onDatasetChanged()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Dataset Management</h1>
          <p className="text-sm text-slate-400">
            Inspect active cricket data or upload, validate, and preview custom CSV datasets.
          </p>
        </div>
        <button
          onClick={handleReset}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-emerald-500/40 hover:text-white disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
          Restore Default IPL Dataset
        </button>
      </div>

      {error && <ErrorState message={error} onRetry={loadInfo} />}
      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* Active Dataset Card */}
      {loading ? (
        <LoadingState message="Reading active dataset info..." />
      ) : (
        info && (
          <div className="glass-card rounded-2xl p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <Database className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-lg font-semibold text-white">
                  {info.dataset_name}
                </h2>
                <p className="text-xs text-slate-400">Source: {info.source}</p>
              </div>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300">
                {info.has_match_logs ? 'Match-wise Logs' : 'Aggregate Stats'}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                <p className="text-xs text-slate-400">Players</p>
                <p className="font-display mt-1 text-xl font-bold text-white">
                  {formatNumber(info.total_players)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                <p className="text-xs text-slate-400">Matches</p>
                <p className="font-display mt-1 text-xl font-bold text-white">
                  {formatNumber(info.total_matches)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                <p className="text-xs text-slate-400">Match Records</p>
                <p className="font-display mt-1 text-xl font-bold text-white">
                  {formatNumber(info.total_match_records)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                <p className="text-xs text-slate-400">Seasons Covered</p>
                <p className="font-display mt-1 text-xl font-bold text-white">
                  {info.seasons.length > 0
                    ? `${info.seasons[0]}–${info.seasons[info.seasons.length - 1]}`
                    : 'N/A'}
                </p>
              </div>
            </div>
          </div>
        )
      )}

      {/* Upload & Validate Card */}
      <div className="glass-card rounded-2xl p-6">
        <h2 className="font-display text-lg font-semibold text-white">Upload Cricket CSV</h2>
        <p className="mt-1 text-xs text-slate-400">
          Supports <strong>Match-wise batting logs</strong> (required:{' '}
          <code className="text-emerald-300">match_id, player, runs, balls_faced</code>) or{' '}
          <strong>Player aggregate stats</strong> (required:{' '}
          <code className="text-emerald-300">player, matches, runs, balls_faced</code>).
        </p>

        <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-700 bg-slate-900/40 p-8 text-center">
          <Upload className="h-9 w-9 text-slate-400" />
          <label
            htmlFor="csv-upload-input"
            className="mt-3 cursor-pointer rounded-xl bg-slate-800 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
          >
            Choose CSV File
          </label>
          <input
            ref={fileInputRef}
            id="csv-upload-input"
            type="file"
            accept=".csv"
            className="hidden"
            onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
          />
          <p className="mt-2 text-xs text-slate-400">
            {selectedFile ? `Selected: ${selectedFile.name}` : 'No file selected'}
          </p>

          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <button
              onClick={handleValidate}
              disabled={!selectedFile || busy}
              className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-100 transition hover:border-sky-400 disabled:opacity-40"
            >
              Validate & Preview
            </button>
            <button
              onClick={handleUpload}
              disabled={!selectedFile || busy || (report !== null && !report.is_valid)}
              className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
            >
              Upload & Activate
            </button>
          </div>
        </div>
      </div>

      {/* Validation Report */}
      {report && (
        <div className="glass-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {report.is_valid ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-400" />
              ) : (
                <XCircle className="h-6 w-6 text-rose-400" />
              )}
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Validation Report: {report.filename}
                </h3>
                <p className="text-xs text-slate-400">
                  Detected schema: <span className="text-slate-200">{report.dataset_type}</span>
                </p>
              </div>
            </div>
            <span
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                report.is_valid
                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/15 text-rose-300'
              }`}
            >
              {report.is_valid ? 'Valid CSV' : 'Invalid CSV'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-900/60 p-3 border border-slate-800">
              <p className="text-xs text-slate-400">Rows</p>
              <p className="font-display text-lg font-bold text-white">{report.row_count}</p>
            </div>
            <div className="rounded-xl bg-slate-900/60 p-3 border border-slate-800">
              <p className="text-xs text-slate-400">Columns</p>
              <p className="font-display text-lg font-bold text-white">{report.column_count}</p>
            </div>
            <div className="rounded-xl bg-slate-900/60 p-3 border border-slate-800">
              <p className="text-xs text-slate-400">Missing Cells</p>
              <p className="font-display text-lg font-bold text-amber-300">
                {report.total_missing_cells}
              </p>
            </div>
            <div className="rounded-xl bg-slate-900/60 p-3 border border-slate-800">
              <p className="text-xs text-slate-400">Duplicate Rows</p>
              <p className="font-display text-lg font-bold text-amber-300">
                {report.duplicate_rows}
              </p>
            </div>
          </div>

          {report.errors.length > 0 && (
            <div className="space-y-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4">
              {report.errors.map((e, i) => (
                <p key={i} className="text-xs text-rose-200">
                  • {e}
                </p>
              ))}
            </div>
          )}

          {report.warnings.length > 0 && (
            <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
              {report.warnings.map((w, i) => (
                <p key={i} className="flex items-start gap-2 text-xs text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>{w}</span>
                </p>
              ))}
            </div>
          )}

          {report.preview.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Data Preview (first {report.preview.length} rows)
              </h4>
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
                  <thead className="bg-slate-900/80 text-slate-300">
                    <tr>
                      {report.columns.map((col) => (
                        <th key={col} className="whitespace-nowrap px-3 py-2 font-medium">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-slate-300">
                    {report.preview.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/40">
                        {report.columns.map((col) => (
                          <td key={col} className="whitespace-nowrap px-3 py-2">
                            {row[col] === null || row[col] === undefined ? '—' : String(row[col])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
