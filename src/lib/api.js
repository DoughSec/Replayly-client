import { DEFAULT_API_BASE } from './constants.js'

const STORAGE_KEY = 'replayly-session'

export function getSession() {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY)) || { token: '', user: null }
  } catch {
    return { token: '', user: null }
  }
}

export function saveSession(session) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
}

export function clearSession() {
  window.localStorage.removeItem(STORAGE_KEY)
}

export async function apiGet(path, token) {
  return request(path, { method: 'GET' }, token)
}

export async function apiPost(path, body, token) {
  return request(path, { method: 'POST', body: JSON.stringify(body) }, token)
}

export async function apiPatch(path, body, token) {
  return request(path, { method: 'PATCH', body: JSON.stringify(body) }, token)
}

export async function apiDelete(path, token) {
  return request(path, { method: 'DELETE' }, token)
}

async function request(path, options, token) {
  const response = await fetch(resolveApiUrl(path), {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })

  if (response.status === 204) {
    return null
  }

  const text = await response.text()
  const data = text ? safeJson(text) : null

  if (!response.ok) {
    const error = new Error(data?.message || data?.error || `Request failed with status ${response.status}`)
    error.status = response.status
    error.payload = data
    throw error
  }

  return data
}

function safeJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    return { message: text }
  }
}

function resolveApiUrl(path) {
  if (/^https?:\/\//i.test(path)) return path
  if (path.startsWith('/')) return `${DEFAULT_API_BASE}${path.replace(/^\/api/, '')}`
  return `${DEFAULT_API_BASE}/${path}`
}
