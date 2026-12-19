import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App.jsx'
import { jsonResponse } from './test/fetchMock.js'

// recharts measures its container, which jsdom can't do.
vi.mock('./components/TrendChart.jsx', () => ({
  default: ({ points }) => <p>chart with {points.length} points</p>,
}))

afterEach(() => vi.unstubAllGlobals())

const trend = { timezone: 'UTC', days: 30, points: [] }
const log = (id, patient, description) => ({
  id, patient_id: patient, description, severity: 3, timestamp: `2026-01-0${id}T08:00:00Z`,
})

// Route fetches by URL, so each test describes the server it wants.
function serve(handler) {
  const fetch = vi.fn((url, options) => handler(url, options))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

describe('App', () => {
  it('loads the demo patient on start', async () => {
    serve((url) => (url.includes('severity-trend') ? jsonResponse(200, trend) : jsonResponse(200, { data: [log(1, 'DEMO', 'Headache')] })))
    render(<App />)

    expect(await screen.findByText('Headache')).toBeInTheDocument()
    expect(screen.getByText('chart with 0 points')).toBeInTheDocument()
  })

  it('shows a retry option when loading fails, and recovers', async () => {
    let up = false
    serve((url) => {
      if (!up) return Promise.reject(new TypeError('Failed to fetch'))
      return url.includes('severity-trend') ? jsonResponse(200, trend) : jsonResponse(200, { data: [log(1, 'DEMO', 'Back pain')] })
    })
    const user = userEvent.setup()
    render(<App />)

    const alerts = await screen.findAllByRole('alert')
    expect(alerts[0]).toHaveTextContent(/couldn't reach the server/i)

    up = true
    await user.click(within(alerts[0]).getByRole('button', { name: /try again/i }))
    expect(await screen.findByText('Back pain')).toBeInTheDocument()
  })

  it("never shows the previous patient's logs after switching", async () => {
    let releaseSlowDemo
    serve((url) => {
      if (url.includes('severity-trend')) return jsonResponse(200, trend)
      if (url.includes('/DEMO/')) return new Promise((resolve) => (releaseSlowDemo = resolve))
      return jsonResponse(200, { data: [log(2, 'BOB', "Bob's rash")] })
    })
    const user = userEvent.setup()
    render(<App />)

    const input = screen.getByLabelText(/patient id/i)
    await user.clear(input)
    await user.type(input, 'bob')
    await user.click(screen.getByRole('button', { name: 'Switch patient' }))
    expect(await screen.findByText("Bob's rash")).toBeInTheDocument()

    // DEMO's slow response arrives late and must be ignored.
    releaseSlowDemo(await jsonResponse(200, { data: [log(1, 'DEMO', "Demo's headache")] }))
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.queryByText("Demo's headache")).not.toBeInTheDocument()
    expect(screen.getByText("Bob's rash")).toBeInTheDocument()
  })

  it('rejects an invalid patient ID without fetching', async () => {
    const fetch = serve((url) => (url.includes('severity-trend') ? jsonResponse(200, trend) : jsonResponse(200, { data: [] })))
    const user = userEvent.setup()
    render(<App />)
    await screen.findByText(/no symptoms logged yet/i)
    const callsBefore = fetch.mock.calls.length

    const input = screen.getByLabelText(/patient id/i)
    await user.clear(input)
    await user.type(input, 'not valid!')
    await user.click(screen.getByRole('button', { name: 'Switch patient' }))

    expect(screen.getByText(/use 1-32 letters/i)).toBeInTheDocument()
    expect(fetch.mock.calls.length).toBe(callsBefore)
  })

  it('reloads the table after a save and highlights the new row', async () => {
    let logs = [log(1, 'DEMO', 'Headache')]
    serve((url, options) => {
      if (url.includes('severity-trend')) return jsonResponse(200, trend)
      if (options?.method === 'POST') {
        const saved = log(2, 'DEMO', 'Nausea')
        logs = [...logs, saved]
        return jsonResponse(201, { message: 'Symptom logged successfully', data: saved })
      }
      return jsonResponse(200, { data: logs })
    })
    const user = userEvent.setup()
    render(<App />)
    await screen.findByText('Headache')

    await user.type(screen.getByLabelText(/what are you feeling/i), 'Nausea')
    await user.click(screen.getByRole('radio', { name: '5' }))
    await user.click(screen.getByRole('button', { name: /save entry/i }))

    const row = (await screen.findByRole('cell', { name: 'Nausea' })).closest('tr')
    expect(row).toHaveClass('row-new')
    const rows = screen.getAllByRole('row')
    expect(rows[rows.length - 1]).toBe(row)
  })
})

describe('App routing', () => {
  const summaryBody = {
    patient_id: 'BOB',
    generated_at: '2026-03-30T15:00:00Z',
    period: { start: '2026-03-01', end: '2026-03-30', days: 30, timezone: 'UTC' },
    totals: { entries: 0, days_logged: 0, average_severity: null, highest_severity: null },
    change: null,
    worst_entries: [],
    recurring_symptoms: [],
    entries: [],
  }

  function serveAll() {
    return serve((url) => {
      if (url.includes('severity-trend')) return jsonResponse(200, trend)
      if (url.includes('/summary')) {
        const patientId = url.split('/')[3]
        return jsonResponse(200, { ...summaryBody, patient_id: patientId })
      }
      return jsonResponse(200, { data: [] })
    })
  }

  it('opens the patient and page named in the URL', async () => {
    window.location.hash = '#/patient/bob/summary'
    const fetch = serveAll()
    render(<App />)

    expect(await screen.findByRole('heading', { name: 'Patient BOB' })).toBeInTheDocument()
    expect(fetch.mock.calls.some(([url]) => url.startsWith('/api/patients/BOB/summary'))).toBe(true)
  })

  it('goes from the tracker to the summary and back', async () => {
    serveAll()
    const user = userEvent.setup()
    render(<App />)
    await screen.findByText(/no symptoms logged yet/i)

    await user.click(screen.getByRole('link', { name: 'Doctor summary' }))
    expect(await screen.findByRole('heading', { name: 'Patient DEMO' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#/patient/DEMO/summary')

    await user.click(screen.getByRole('link', { name: /back to tracker/i }))
    expect(await screen.findByRole('heading', { name: 'Log a symptom' })).toBeInTheDocument()
  })

  it('puts a newly opened patient in the URL', async () => {
    serveAll()
    const user = userEvent.setup()
    render(<App />)
    await screen.findByText(/no symptoms logged yet/i)

    const input = screen.getByLabelText(/patient id/i)
    await user.clear(input)
    await user.type(input, 'alice')
    await user.click(screen.getByRole('button', { name: 'Switch patient' }))

    expect(window.location.hash).toBe('#/patient/ALICE')
  })
})
