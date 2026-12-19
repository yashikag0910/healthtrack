import { vi } from 'vitest'

// Helpers to fake fetch responses in tests.
export function jsonResponse(status, body) {
  return Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  )
}

export function mockFetch(...responses) {
  const fn = vi.fn()
  for (const response of responses) fn.mockImplementationOnce(() => response())
  vi.stubGlobal('fetch', fn)
  return fn
}
