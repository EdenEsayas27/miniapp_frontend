'use client'

import { useEffect, useState } from 'react'
import { Clock } from 'lucide-react'

interface IdleWarningModalProps {
  secondsRemaining: number
  onStayLoggedIn: () => void
  onLogout: () => void
}

export function IdleWarningModal({ secondsRemaining, onStayLoggedIn, onLogout }: IdleWarningModalProps) {
  const [secs, setSecs] = useState(secondsRemaining)

  // Count down locally so the display updates every second without re-rendering the parent
  useEffect(() => {
    setSecs(secondsRemaining)
  }, [secondsRemaining])

  useEffect(() => {
    const id = setInterval(() => setSecs(s => Math.max(0, s - 1)), 1000)
    return () => clearInterval(id)
  }, [])

  const mins = Math.floor(secs / 60)
  const pad  = (n: number) => String(n).padStart(2, '0')
  const display = mins > 0 ? `${mins}:${pad(secs % 60)}` : `${secs}s`

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />

      {/* Dialog */}
      <div className="relative bg-[var(--surface)] border border-[var(--border)] rounded-2xl shadow-2xl p-6 w-full max-w-sm space-y-4 animate-in fade-in-0 zoom-in-95">
        <div className="flex items-start gap-3">
          <div className="shrink-0 w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
            <Clock className="w-5 h-5 text-amber-500" />
          </div>
          <div>
            <h2 className="text-[15px] font-bold text-[var(--text)]">Session Expiring</h2>
            <p className="text-[13px] text-[var(--text-3)] mt-1 leading-relaxed">
              You have been inactive. Your session will end in{' '}
              <span className="font-bold text-amber-500 font-mono">{display}</span>.
            </p>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onStayLoggedIn}
            className="flex-1 h-9 rounded-xl bg-[var(--red)] hover:bg-[var(--red-hover)] text-white text-[13px] font-semibold transition-colors"
          >
            Stay Logged In
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex-1 h-9 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface)] text-[var(--text-2)] text-[13px] font-semibold transition-colors"
          >
            Log Out
          </button>
        </div>
      </div>
    </div>
  )
}
