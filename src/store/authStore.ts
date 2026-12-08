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
}

interface AuthState {
  user: PortalUser | null
  token: string | null
  login: (username: string, password: string) => Promise<{ success: boolean; error?: string }>
  verifySession: () => Promise<PortalUser | null>
  logout: () => void
  changePassword: (newPassword: string, currentPassword?: string) => Promise<{ success: boolean; error?: string }>
  setUser: (user: PortalUser | null) => void
}

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5164').replace(/\/+$/, '')

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,

      login: async (username, password) => {
        try {
          const response = await fetch(`${API_BASE}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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

          const u = data.user || data
          if (!u || !u.role) {
            return { success: false, error: 'Invalid response from server' }
          }

          const user: PortalUser = {
            id: u.id ?? u.user_id ?? '',
            username: u.username ?? username,
            fullName: u.fullName ?? u.full_name ?? '',
            email: u.email ?? '',
            role: (u.role?.toUpperCase() as UserRole) ?? 'USER',
            miniAppId: u.miniAppId ?? u.mini_app_id ?? undefined,
            miniAppName: u.miniAppName ?? u.mini_app_name ?? undefined,
          }

          set({ user, token: data.token ?? null })
          return { success: true }
        } catch {
          return { success: false, error: 'Unable to reach the server. Please check your connection and try again.' }
        }
      },

      verifySession: async () => {
        try {
          const { token } = get()
          const headers: Record<string, string> = {}
          if (token) headers['Authorization'] = `Bearer ${token}`

          const res = await fetch(`${API_BASE}/api/auth/me`, {
            method: 'GET',
            headers,
            credentials: 'include',
          })

          if (!res.ok) {
            set({ user: null, token: null })
            return null
          }

          const u = await res.json().catch(() => null)
          if (!u || !u.role) {
            set({ user: null, token: null })
            return null
          }

          const verifiedUser: PortalUser = {
            id: u.userId ?? u.id ?? '',
            username: u.username ?? '',
            fullName: u.fullName ?? '',
            email: u.email ?? '',
            role: (u.role?.toUpperCase() as UserRole) ?? 'USER',
            miniAppId: u.miniAppId ?? undefined,
          }
          set({ user: verifiedUser })
          return verifiedUser
        } catch {
          set({ user: null, token: null })
          return null
        }
      },

      changePassword: async (newPassword: string, currentPassword?: string) => {
        try {
          const { token } = get()
          const headers: Record<string, string> = { 'Content-Type': 'application/json' }
          if (token) headers['Authorization'] = `Bearer ${token}`

          const res = await fetch(`${API_BASE}/api/auth/change-password`, {
            method: 'POST',
            headers,
            credentials: 'include',
            body: JSON.stringify({ currentPassword, newPassword }),
          })

          if (!res.ok) {
            const data = await res.json().catch(() => ({}))
            return { success: false, error: data.error || data.message || 'Failed to change password' }
          }

          // Clear local auth state since backend invalidates the session on password change
          set({ user: null, token: null })
          return { success: true }
        } catch {
          return { success: false, error: 'Unable to reach the server. Please check your connection and try again.' }
        }
      },

      logout: () => {
        try {
          fetch(`${API_BASE}/api/auth/logout`, {
            method: 'POST',
            credentials: 'include',
          }).catch(() => {})
        } catch {
          // ignore
        }
        set({ user: null, token: null })
      },

      setUser: (user) => set({ user }),
    }),
    {
      name: 'zemen-miniapp-auth',
      partialize: (state) => ({
        user: state.user,
        token: state.token,
      }),
    }
  )
)
