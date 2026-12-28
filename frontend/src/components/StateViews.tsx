import { AlertCircle, Database, Loader2 } from 'lucide-react'

export function LoadingState({ message = 'Loading analytics...' }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-slate-400">
      <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
      <p className="mt-3 text-sm">{message}</p>
    </div>
  )
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div className="glass-card mx-auto my-8 max-w-xl rounded-2xl border-rose-500/30 p-6 text-center">
      <AlertCircle className="mx-auto h-9 w-9 text-rose-400" />
      <h3 className="font-display mt-3 text-lg font-semibold text-white">Something went wrong</h3>
      <p className="mt-2 text-sm text-slate-300">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-4 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
        >
          Try Again
        </button>
      )}
    </div>
  )
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
}) {
  return (
    <div className="glass-card my-6 rounded-2xl p-10 text-center">
      <Database className="mx-auto h-10 w-10 text-slate-500" />
      <h3 className="font-display mt-3 text-lg font-semibold text-white">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">{description}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-5 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
        >
          {actionLabel}
        </button>
      )}
    </div>
  )
}
