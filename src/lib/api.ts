/**
 * apiFetch – thin wrapper around fetch() that:
 *  - Relies on the HttpOnly __ma_a session cookie for authentication (cookie-based)
 *  - Sends the CSRF header required for mutating /api/** calls
 *  - On 401, clears the auth store and redirects to /login
 *  - On 403 PASSWORD_CHANGE_REQUIRED, flags the store so the UI forces the ChangePasswordModal
 */

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5164').replace(/\/+$/, '')

function redirectLogin() {
  if (typeof window !== 'undefined') {
    window.location.href = '/miniapp/login'
  }
}

export async function apiFetch<T = unknown>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    // CSRF defense for cookie-authenticated portal APIs.
    'X-Requested-With': 'miniapp-portal',
    ...(options.headers as Record<string, string>),
  }

  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE}${endpoint}`

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  })

  if (response.status === 401) {
    redirectLogin()
    throw new Error('Unauthorized')
  }

  if (response.status === 403) {
    const body = await response.text().catch(() => '')
    if (body.includes('PASSWORD_CHANGE_REQUIRED')) {
      // Force the non-dismissable change-password modal from any layout that renders it.
      try {
        const { useAuthStore } = await import('@/store/authStore')
        useAuthStore.getState().requirePasswordChange()
      } catch {
        redirectLogin()
      }
      throw new Error('PASSWORD_CHANGE_REQUIRED')
    }
  }

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}`
    try {
      const errorJson = await response.json()
      errorMessage = errorJson.error || errorJson.message || errorMessage
    } catch {
      const text = await response.text().catch(() => '')
      if (text) errorMessage = text
    }
    throw new Error(errorMessage)
  }

  return response.json()
}
