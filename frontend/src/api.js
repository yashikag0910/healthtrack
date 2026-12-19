// Every call to the backend goes through request(), so the components only
// ever see two outcomes: parsed JSON, or an ApiError with a message that is
// safe to show to the user.

const TIMEOUT_MS = 8000

export const NETWORK_ERROR = "Couldn't reach the server. Check your connection and try again."
export const SERVER_ERROR = 'Something went wrong on our side. Please try again.'

export class ApiError extends Error {
  constructor(message, { status = null, fields = {} } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    // Per-field messages from a 422, e.g. { severity: 'Severity must be ...' }.
    this.fields = fields
  }
}

async function request(path, options = {}) {
  let response
  try {
    response = await fetch(path, {
      ...options,
      headers: { Accept: 'application/json', ...options.headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    // fetch only rejects when no response arrived: offline, server down, timeout.
    throw new ApiError(NETWORK_ERROR)
  }

  const body = await response.json().catch(() => null)

  if (response.status === 422) {
    throw new ApiError(body?.message ?? 'Please check the highlighted fields.', {
      status: 422,
      fields: body?.errors ?? {},
    })
  }
  if (!response.ok || body === null) {
    throw new ApiError(SERVER_ERROR, { status: response.status })
  }
  return body
}

const patientPath = (patientId) => `/api/patients/${encodeURIComponent(patientId)}`

export async function getLogs(patientId) {
  const body = await request(`${patientPath(patientId)}/symptoms`)
  return body.data
}

export function createSymptom(patientId, entry) {
  return request(`${patientPath(patientId)}/symptoms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entry),
  })
}

export function getTrend(patientId, timeZone = browserTimeZone()) {
  const query = new URLSearchParams({ tz: timeZone })
  return request(`${patientPath(patientId)}/severity-trend?${query}`)
}

// The server groups entries by this timezone, so "today" matches the user's day.
export function browserTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

export function getSummary(patientId, timeZone = browserTimeZone()) {
  const query = new URLSearchParams({ tz: timeZone })
  return request(`${patientPath(patientId)}/summary?${query}`)
}
