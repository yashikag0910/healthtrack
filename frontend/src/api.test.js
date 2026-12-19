import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, NETWORK_ERROR, SERVER_ERROR, createSymptom, getLogs } from './api.js'
import { jsonResponse, mockFetch } from './test/fetchMock.js'

afterEach(() => vi.unstubAllGlobals())

describe('api request handling', () => {
  it('returns parsed JSON on success', async () => {
    mockFetch(() => jsonResponse(200, { data: [{ id: 1 }] }))
    await expect(getLogs('DEMO')).resolves.toEqual([{ id: 1 }])
  })

  it('sends the entry as JSON to the patient URL', async () => {
    const fetch = mockFetch(() => jsonResponse(201, { message: 'ok', data: {} }))
    await createSymptom('DEMO', { description: 'Cough', severity: 3 })

    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('/api/patients/DEMO/symptoms')
    expect(options.method).toBe('POST')
    expect(JSON.parse(options.body)).toEqual({ description: 'Cough', severity: 3 })
  })

  it('turns a network failure into a friendly error', async () => {
    mockFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    await expect(getLogs('DEMO')).rejects.toMatchObject({ name: 'ApiError', message: NETWORK_ERROR })
  })

  it('exposes per-field messages from a 422', async () => {
    mockFetch(() =>
      jsonResponse(422, { message: 'Validation failed', errors: { severity: 'Severity must be ...' } }),
    )
    const error = await createSymptom('DEMO', {}).catch((e) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(422)
    expect(error.message).toBe('Validation failed')
    expect(error.fields).toEqual({ severity: 'Severity must be ...' })
  })

  it('hides server error details behind a generic message', async () => {
    mockFetch(() => jsonResponse(500, { message: 'Internal server error' }))
    await expect(getLogs('DEMO')).rejects.toMatchObject({ message: SERVER_ERROR, status: 500 })
  })

  it('treats a non-JSON response as a server error', async () => {
    mockFetch(() => Promise.resolve(new Response('<html>Bad gateway</html>', { status: 502 })))
    await expect(getLogs('DEMO')).rejects.toMatchObject({ message: SERVER_ERROR })
  })
})
