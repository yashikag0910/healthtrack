import { useEffect, useState } from 'react'
import { getSummary, getTrend } from '../api.js'
import { formatDate, formatDateTime, formatLongDay, severityLevel } from '../format.js'
import { hashFor } from '../route.js'
import { describeChange } from '../summaryText.js'
import AppHeader from './AppHeader.jsx'
import LoadError from './LoadError.jsx'
import SymptomTable from './SymptomTable.jsx'
import TrendChart from './TrendChart.jsx'

// A one-page report of the last 30 days for the patient to print or save as
// a PDF and hand to their doctor. Print styles hide the app chrome.
export default function DoctorSummary({ patientId, onPatientChange }) {
  const [version, setVersion] = useState(0)
  const [state, setState] = useState({ key: null, summary: null, trend: [], error: '' })
  const requestKey = `${patientId}#${version}`

  useEffect(() => {
    let stale = false
    Promise.all([getSummary(patientId), getTrend(patientId)])
      .then(([summary, trend]) => {
        if (!stale) setState({ key: requestKey, summary, trend: trend.points, error: '' })
      })
      .catch((error) => {
        if (!stale) setState({ key: requestKey, summary: null, trend: [], error: error.message })
      })
    return () => {
      stale = true
    }
  }, [patientId, requestKey])

  const { summary, trend, error } = state
  const loading = state.key !== requestKey

  return (
    <div className="app">
      <AppHeader patientId={patientId} onPatientChange={onPatientChange}>
        <a className="button-secondary" href={hashFor(patientId)}>
          Back to tracker
        </a>
        <button
          type="button"
          className="button-primary"
          onClick={() => window.print()}
          disabled={!summary}
        >
          Print or save as PDF
        </button>
      </AppHeader>

      <main>
        {error ? (
          <LoadError message={error} onRetry={() => setVersion((v) => v + 1)} />
        ) : loading && !summary ? (
          <p className="empty-state">Loading…</p>
        ) : (
          <Report summary={summary} trend={trend} />
        )}
      </main>
    </div>
  )
}

function Report({ summary, trend }) {
  const { period, totals, change } = summary
  const empty = totals.entries === 0

  return (
    <article className="card report" aria-labelledby="report-title">
      <header className="report-header">
        <div>
          <p className="eyebrow">Symptom summary for a healthcare provider</p>
          <h2 id="report-title">Patient {summary.patient_id}</h2>
        </div>
        <dl className="report-meta">
          <div>
            <dt>Period</dt>
            <dd>
              {formatLongDay(period.start)} – {formatLongDay(period.end)} ({period.days} days)
            </dd>
          </div>
          <div>
            <dt>Generated</dt>
            <dd>{formatDateTime(summary.generated_at)}</dd>
          </div>
        </dl>
      </header>

      {empty ? (
        <p className="empty-state">No symptoms were logged in the last {period.days} days.</p>
      ) : (
        <>
          <section className="report-section" aria-labelledby="glance-title">
            <h3 id="glance-title">At a glance</h3>
            <dl className="trend-stats report-stats">
              <Stat label="Entries" value={totals.entries} />
              <Stat label="Days with entries" value={totals.days_logged} suffix={` / ${period.days}`} />
              <Stat label="Average severity" value={totals.average_severity} suffix=" / 10" />
              <Stat label="Highest severity" value={totals.highest_severity} suffix=" / 10" />
            </dl>
            <p className={`change change-${change?.direction ?? 'none'}`}>{describeChange(change)}</p>
          </section>

          <section className="report-section" aria-labelledby="chart-title">
            <h3 id="chart-title">Average severity per day</h3>
            <TrendChart points={trend} showStats={false} />
          </section>

          <div className="report-columns">
            <section className="report-section" aria-labelledby="worst-title">
              <h3 id="worst-title">Most severe entries</h3>
              <SymptomTable logs={summary.worst_entries} scrollable={false} />
            </section>

            <section className="report-section" aria-labelledby="recurring-title">
              <h3 id="recurring-title">Recurring symptoms</h3>
              <RecurringTable items={summary.recurring_symptoms} />
            </section>
          </div>

          <section className="report-section" aria-labelledby="entries-title">
            <h3 id="entries-title">All entries in this period</h3>
            <SymptomTable logs={summary.entries} scrollable={false} />
          </section>
        </>
      )}

      <footer className="report-notes muted">
        Self-reported by the patient. Severity runs from 1 (barely noticeable) to 10 (worst
        imaginable). Averages combine all symptoms, and days without entries are left out rather
        than counted as 0. Recurring symptoms are matched on wording, ignoring case and spacing.
      </footer>
    </article>
  )
}

function Stat({ label, value, suffix = '' }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {value ?? '–'}
        {value != null && suffix && <span className="muted">{suffix}</span>}
      </dd>
    </div>
  )
}

function RecurringTable({ items }) {
  if (items.length === 0) {
    return <p className="empty-state">No symptom was logged more than once.</p>
  }
  return (
    <div className="table-frame">
      <table className="symptom-table">
        <thead>
          <tr>
            <th scope="col">Symptom</th>
            <th scope="col" className="col-number">Times</th>
            <th scope="col" className="col-severity">Avg</th>
            <th scope="col">Last logged</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.description}>
              <td className="col-description">{item.description}</td>
              <td className="col-number">{item.count}</td>
              <td className="col-severity">
                <span className={`severity-badge ${severityLevel(item.average_severity)}`}>
                  {item.average_severity}
                </span>
              </td>
              <td className="col-when">
                <time dateTime={item.last_logged}>{formatDate(item.last_logged)}</time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
