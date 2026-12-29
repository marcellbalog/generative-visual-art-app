import { useEffect } from 'react'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { useAppStore, type Toast } from '../../state/store'

function ToastItem({ toast }: { toast: Toast }) {
  const dismiss = useAppStore((s) => s.dismissToast)
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(toast.id), toast.kind === 'error' ? 7000 : 3600)
    return () => window.clearTimeout(timer)
  }, [toast.id, toast.kind, dismiss])

  const icon =
    toast.kind === 'success' ? (
      <CheckCircle2 size={15} />
    ) : toast.kind === 'error' ? (
      <XCircle size={15} />
    ) : toast.kind === 'warning' ? (
      <AlertTriangle size={15} />
    ) : (
      <Info size={15} />
    )

  return (
    <div className={`toast toast-${toast.kind}`} role="status">
      <span className="toast-icon">{icon}</span>
      <span className="toast-message">{toast.message}</span>
      <button className="toast-close" onClick={() => dismiss(toast.id)} aria-label="Dismiss notification">
        <X size={13} />
      </button>
    </div>
  )
}

export function Toasts() {
  const toasts = useAppStore((s) => s.toasts)
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </div>
  )
}
