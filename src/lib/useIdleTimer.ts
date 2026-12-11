'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const IDLE_MS      = 15 * 60 * 1000   // 15 minutes total idle time
const WARNING_MS   =  2 * 60 * 1000   // show warning 2 minutes before logout
const WARN_AFTER   = IDLE_MS - WARNING_MS  // start warning after 13 minutes

const ACTIVITY_EVENTS = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart', 'touchmove'] as const

interface IdleTimerResult {
  /** True when the warning dialog should be visible */
  warnVisible: boolean
  /** Seconds remaining until forced logout (only meaningful when warnVisible) */
  secondsRemaining: number
  /** Call this when the user clicks "Stay logged in" */
  reset: () => void
}

/**
 * Tracks user inactivity.
 * - After WARN_AFTER ms of no activity, sets warnVisible = true
 * - After WARNING_MS more ms, calls onTimeout
 * - Any activity before onTimeout fires resets the whole clock
 */
export function useIdleTimer(onTimeout: () => void, enabled: boolean): IdleTimerResult {
  const [warnVisible, setWarnVisible]         = useState(false)
  const [secondsRemaining, setSecondsRemaining] = useState(WARNING_MS / 1000)

  const warnTimer    = useRef<ReturnType<typeof setTimeout> | null>(null)
  const logoutTimer  = useRef<ReturnType<typeof setTimeout> | null>(null)
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const onTimeoutRef = useRef(onTimeout)

  useEffect(() => { onTimeoutRef.current = onTimeout }, [onTimeout])

  const clearAll = useCallback(() => {
    if (warnTimer.current)   clearTimeout(warnTimer.current)
    if (logoutTimer.current) clearTimeout(logoutTimer.current)
    if (countdownRef.current) clearInterval(countdownRef.current)
    warnTimer.current   = null
    logoutTimer.current = null
    countdownRef.current = null
  }, [])

  const reset = useCallback(() => {
    clearAll()
    setWarnVisible(false)
    setSecondsRemaining(WARNING_MS / 1000)

    if (!enabled) return

    warnTimer.current = setTimeout(() => {
      setWarnVisible(true)
      setSecondsRemaining(WARNING_MS / 1000)

      // Start countdown display
      countdownRef.current = setInterval(() => {
        setSecondsRemaining(s => Math.max(0, s - 1))
      }, 1000)

      // Final logout timer
      logoutTimer.current = setTimeout(() => {
        clearAll()
        onTimeoutRef.current()
      }, WARNING_MS)
    }, WARN_AFTER)
  }, [enabled, clearAll])

  // Start/restart when enabled changes
  useEffect(() => {
    if (!enabled) { clearAll(); setWarnVisible(false); return }
    reset()
    return clearAll
  }, [enabled, reset, clearAll])

  // Attach activity listeners
  useEffect(() => {
    if (!enabled) return
    const handler = () => { if (!warnVisible) reset() }
    ACTIVITY_EVENTS.forEach(ev => window.addEventListener(ev, handler, { passive: true }))
    return () => ACTIVITY_EVENTS.forEach(ev => window.removeEventListener(ev, handler))
  }, [enabled, warnVisible, reset])

  return { warnVisible, secondsRemaining, reset }
}
