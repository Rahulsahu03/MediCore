const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api/v1'

export type ApiEnvelope<T> = {
  data: T
  meta?: {
    total: number
    page: number
    limit: number
    total_pages: number
  }
}

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function getAccessToken() {
  return typeof window === 'undefined' ? null : window.sessionStorage.getItem('medicore_access_token')
}

export function getRefreshToken() {
  return typeof window === 'undefined' ? null : window.sessionStorage.getItem('medicore_refresh_token')
}

export function saveSession(accessToken: string, refreshToken: string) {
  window.sessionStorage.setItem('medicore_access_token', accessToken)
  window.sessionStorage.setItem('medicore_refresh_token', refreshToken)
}

export function clearSession() {
  window.sessionStorage.removeItem('medicore_access_token')
  window.sessionStorage.removeItem('medicore_refresh_token')
}

let refreshInFlight: Promise<boolean> | null = null

async function refreshSession() {
  if (refreshInFlight) return refreshInFlight
  const refreshToken = getRefreshToken()
  if (!refreshToken) return false

  refreshInFlight = (async () => {
    let response: Response
    try {
      response = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      })
    } catch {
      throw new ApiError('Cannot reach the MediCore API to refresh your session.', 0)
    }

    if (!response.ok) {
      clearSession()
      return false
    }

    const payload = await response.json()
    if (!payload?.data?.accessToken || !payload?.data?.refreshToken) {
      clearSession()
      return false
    }
    saveSession(payload.data.accessToken, payload.data.refreshToken)
    return true
  })()

  try {
    return await refreshInFlight
  } finally {
    refreshInFlight = null
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  async function send() {
    const headers = new Headers(init.headers)
    headers.set('Accept', 'application/json')
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    const token = getAccessToken()
    if (token) headers.set('Authorization', `Bearer ${token}`)

    try {
      return await fetch(`${API_BASE}${path}`, { ...init, headers })
    } catch {
      throw new ApiError('Cannot reach the MediCore API. Check that the backend is running.', 0)
    }
  }

  let response = await send()
  if (response.status === 401 && !path.startsWith('/auth/')) {
    if (await refreshSession()) response = await send()
  }
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const message = payload?.error?.message || payload?.message || `Request failed (${response.status})`
    throw new ApiError(message, response.status)
  }

  return payload as T
}
