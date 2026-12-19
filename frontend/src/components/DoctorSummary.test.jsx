import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse } from '../test/fetchMock.js'
import DoctorSummary from './DoctorSummary.jsx'

vi.mock('./TrendChart.jsx', () => ({ default: () => <p>trend chart</p> }))

afterEach(() => vi.unstubAllGlobals())

const entry = (id, description, severity, day) => ({
  id,
  patient_id: 'DEMO',
  description,
  severity,
  timestamp: `2026-03-${String(day).padStart(2, '0')}T09:00:00Z`,
  created_at: `2026-03-${String(day).padStart(2, '0')}T09:00:00Z`,
})

const entries = [entry(1, 'Migraine', 8, 3), entry(2, 'Back pain', 3, 10), entry(3, 'migraine', 6, 20)]

const summary = {
  patient_id: 'DEMO',
  generated_at: '2026-03-30T15:00:00Z',
  period: { start: '2026-03-01', end: '2026-03-30', days: 30, timezone: 'UTC' },
  totals: { entries: 3, days_logged: 3, average_severity: 5.7, highest_severity: 8 },
  change: { earlier_average: 5.5, recent_average: 6, difference: 0.5, direction: 'worsening' },
  worst_entries: [entries[0], entries[2], entries[1]],
  recurring_symptoms: [
    { description: 'migraine', count: 2, average_severity: 7, last_logged: '2026-03-20T09:00:00Z' },
  ],
  entries,
}

function serve(summaryBody, { failFirst = false } = {}) {
  let calls = 0
  const fetch = vi.fn((url) => {
    if (url.includes('/summary')) {
      calls += 1
      if (failFirst && calls === 1) return Promise.reject(new TypeError('Failed to fetch'))
      return jsonResponse(200, summaryBody)
    }
    return jsonResponse(200, { timezone: 'UTC', days: 30, points: [] })
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

describe('DoctorSummary', () => {
  it('shows the period, totals, direction and tables', async () => {
    serve(summary)
    render(<DoctorSummary patientId="DEMO" onPatientChange={() => {}} />)

    expect(await screen.findByRole('heading', { name: 'Patient DEMO' })).toBeInTheDocument()
    expect(screen.getByText(/1 Mar 2026 – 30 Mar 2026 \(30 days\)/)).toBeInTheDocument()
    expect(screen.getByText('Average severity').nextSibling).toHaveTextContent('5.7 / 10')
    expect(screen.getByText(/getting worse.*rose from 5.5.*to 6/)).toHaveClass('change-worsening')
    expect(screen.getByText('trend chart')).toBeInTheDocument()

    const worst = screen.getByRole('region', { name: 'Most severe entries' })
    expect(within(worst).getAllByRole('row')[1]).toHaveTextContent('Migraine')

    const recurring = screen.getByRole('region', { name: 'Recurring symptoms' })
    expect(within(recurring).getByText('migraine').closest('tr')).toHaveTextContent('2')

    const all = screen.getByRole('region', { name: 'All entries in this period' })
    expect(within(all).getAllByRole('row')).toHaveLength(4) // header + 3
  })

  it('says so when nothing was logged in the period', async () => {
    serve({
      ...summary,
      totals: { entries: 0, days_logged: 0, average_severity: null, highest_severity: null },
      change: null,
      worst_entries: [],
      recurring_symptoms: [],
      entries: [],
    })
    render(<DoctorSummary patientId="DEMO" onPatientChange={() => {}} />)

    expect(await screen.findByText(/no symptoms were logged in the last 30 days/i)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'At a glance' })).not.toBeInTheDocument()
  })

  it('prints the page from the print button', async () => {
    serve(summary)
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    const user = userEvent.setup()
    render(<DoctorSummary patientId="DEMO" onPatientChange={() => {}} />)

    await user.click(await screen.findByRole('button', { name: /print or save as pdf/i }))

    expect(print).toHaveBeenCalledOnce()
  })

  it('offers a retry when loading fails', async () => {
    serve(summary, { failFirst: true })
    const user = userEvent.setup()
    render(<DoctorSummary patientId="DEMO" onPatientChange={() => {}} />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/couldn't reach the server/i)
    expect(screen.getByRole('button', { name: /print or save as pdf/i })).toBeDisabled()

    await user.click(within(alert).getByRole('button', { name: /try again/i }))
    expect(await screen.findByRole('heading', { name: 'Patient DEMO' })).toBeInTheDocument()
  })

  it('links back to the tracker for the same patient', async () => {
    serve(summary)
    render(<DoctorSummary patientId="DEMO" onPatientChange={() => {}} />)

    expect(screen.getByRole('link', { name: /back to tracker/i })).toHaveAttribute(
      'href',
      '#/patient/DEMO',
    )
  })
})
