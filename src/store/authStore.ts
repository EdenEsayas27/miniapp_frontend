'use client'

import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type UserRole = 'ADMIN' | 'USER'

export interface PortalUser {
  id: string
  username: string
  fullName: string
  email: string
  role: UserRole
  miniAppId?: string
  miniAppName?: string
  mustChangePassword?: boolean
}

interface AuthState {
  user: PortalUser | null
  pendingOtp: { maskedEmail: string; expiresInSeconds: number } | null
  forcePasswordChange: boolean
  requirePasswordChange: () => void
  clearPasswordChangeFlag: () => void
  login: (username: string, password: string) => Promise<{ success: boolean; requiresOtp?: boolean; error?: string }>
  verifyOtp: (otp: string) => Promise<{ success: boolean; error?: string }>
  resendOtp: () => Promise<{ success: boolean; error?: string }>
  verifySession: () => Promise<PortalUser | null>
  logout: () => void
  changePassword: (newPassword: string, currentPassword?: string) => Promise<{ success: boolean; error?: string }>
  setUser: (user: PortalUser | null) => void
}

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5164').replace(/\/+$/, '')

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      pendingOtp: null,
      forcePasswordChange: false,

      requirePasswordChange: () => set({ forcePasswordChange: true }),
      clearPasswordChangeFlag: () => set({ forcePasswordChange: false }),

      login: async (username, password) => {
        try {
          const response = await fetch(`${API_BASE}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'miniapp-portal' },
            credentials: 'include',
            body: JSON.stringify({ username, password }),
          })

          const data = await response.json().catch(() => ({}))

          if (!response.ok) {
            return {
              success: false,
              error: data.message ?? data.error ?? 'Invalid username or password',
            }
          }

          if (data.requiresOtp) {
            // challengeId is in the __ma_mfa HttpOnly cookie — never in this payload.
            set({
              pendingOtp: {
                maskedEmail: data.maskedEmail || 'your email',
                expiresInSeconds: data.expiresInSeconds || 180,
              },
            })
            return { success: true, requiresOtp: true }
          }

          // MFA disabled path: session cookie is set by the server, extract user from body.
          const u = data.user || data
          if (!u || !u.role) {
            return { success: false, error: 'Invalid response from server' }
          }

          set({ user: mapUser(u, username), pendingOtp: null })
          return { success: true }
        } catch {
          return { success: false, error: 'Unable to reach the server. Please check your connection and try again.' }
        }
      },

      verifyOtp: async (otp) => {
        try {
          // No challengeId in the body — the server reads it from the __ma_mfa cookie.
          const response = await fetch(`${API_BASE}/api/auth/verify-otp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'miniapp-portal' },
            credentials: 'include',
            body: JSON.stringify({ otp }),
          })

          const data = await response.json().catch(() => ({}))
          if (!response.ok) {
            return { success: false, error: data.error || data.message || 'Invalid verification code.' }
          }

          const u = data.user || data
          if (!u || !u.role) {
            return { success: false, error: 'Invalid response from server' }
          }

          set({ user: mapUser(u), pendingOtp: null })
          return { success: true }
        } catch {
          return { success: false, error: 'Unable to reach the server. Please try again.' }
        }
      },

      resendOtp: async () => {
        try {
          // No body needed — the server reads the challengeId from the __ma_mfa cookie.
          const response = await fetch(`${API_BASE}/api/auth/resend-otp`, {
            method: 'POST',
            headers: { 'X-Requested-With': 'miniapp-portal' },
            credentials: 'include',
          })
          const data = await response.json().catch(() => ({}))
          if (!response.ok) {
            return { success: false, error: data.error || 'Could not resend code.' }
          }
          return { success: true }
        } catch {
          return { success: false, error: 'Unable to reach the server.' }
        }
      },

      verifySession: async () => {
        try {
          // The __ma_a session cookie is sent automatically by the browser.
          const res = await fetch(`${API_BASE}/api/auth/me`, {
            method: 'GET',
            credentials: 'include',
          })

          if (!res.ok) {
            set({ user: null })
            return null
          }

          const u = await res.json().catch(() => null)
          if (!u || !u.role) {
            set({ user: null })
            return null
          }

          const verifiedUser = mapUser(u)
          set({ user: verifiedUser })
          return verifiedUser
        } catch {
          set({ user: null })
          return null
        }
      },

      changePassword: async (newPassword: string, currentPassword?: string) => {
        try {
          const res = await fetch(`${API_BASE}/api/auth/change-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'miniapp-portal' },
            credentials: 'include',
            body: JSON.stringify({ currentPassword, newPassword }),
          })

          if (!res.ok) {
            const data = await res.json().catch(() => ({}))
            return { success: false, error: data.error || data.message || 'Failed to change password' }
          }

          // Backend invalidates the session cookie on password change.
          set({ user: null, forcePasswordChange: false })
          return { success: true }
        } catch {
          return { success: false, error: 'Unable to reach the server. Please check your connection and try again.' }
        }
      },

      logout: () => {
        try {
          fetch(`${API_BASE}/api/auth/logout`, {
            method: 'POST',
            headers: { 'X-Requested-With': 'miniapp-portal' },
            credentials: 'include',
          }).catch(() => {})
        } catch {
          // ignore
        }
        set({ user: null, forcePasswordChange: false })
      },

      setUser: (user) => set({ user }),
    }),
    {
      name: 'zemen-miniapp-auth',
      // Only persist the user profile — no token ever touches localStorage.
      partialize: (state) => ({
        user: state.user,
      }),
    }
  )
)

function mapUser(u: Record<string, unknown>, fallbackUsername?: string): PortalUser {
  return {
    id: (u.id ?? u.userId ?? u.user_id ?? '') as string,
    username: (u.username ?? fallbackUsername ?? '') as string,
    fullName: (u.fullName ?? u.full_name ?? '') as string,
    email: (u.email ?? '') as string,
    role: ((u.role as string)?.toUpperCase() as UserRole) ?? 'USER',
    miniAppId: (u.miniAppId ?? u.mini_app_id ?? undefined) as string | undefined,
    miniAppName: (u.miniAppName ?? u.mini_app_name ?? undefined) as string | undefined,
    mustChangePassword: (u.mustChangePassword ?? false) as boolean,
  }
}
