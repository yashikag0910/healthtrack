import { useEffect, useState } from 'react'
import { getLogs, getTrend } from '../api.js'
import { hashFor } from '../route.js'
import AppHeader from './AppHeader.jsx'
import LoadError from './LoadError.jsx'
import SymptomForm from './SymptomForm.jsx'
import SymptomTable from './SymptomTable.jsx'
import TrendChart from './TrendChart.jsx'

const EMPTY = { key: null, logs: [], trend: [], error: '' }

// The patient's own page: log a symptom, see the history and the trend.
// App renders it with key={patientId}, so switching patient starts from
// fresh state: no rows, highlight or half-typed entry carry over.
export default function Tracker({ patientId, onPatientChange }) {
  // Bumped after each save (or retry), so the effect below re-fetches.
  const [version, setVersion] = useState(0)
  const [data, setData] = useState(EMPTY)
  const [highlightId, setHighlightId] = useState(null)

  // Each response is stored with the request it answers. Loading is simply
  // "the data on screen isn't for the current request yet".
  const requestKey = `${patientId}#${version}`
  const loading = data.key !== requestKey

  useEffect(() => {
    let stale = false
    Promise.all([getLogs(patientId), getTrend(patientId)])
      .then(([logs, trend]) => {
        if (!stale) setData({ key: requestKey, logs, trend: trend.points, error: '' })
      })
      .catch((error) => {
        if (!stale) setData({ ...EMPTY, key: requestKey, error: error.message })
      })
    // A response that arrives after a newer request (or after this patient's
    // page has closed) is ignored.
    return () => {
      stale = true
    }
  }, [patientId, requestKey])

  function handleSaved(log) {
    setHighlightId(log.id)
    setVersion((v) => v + 1)
  }

  const retry = () => setVersion((v) => v + 1)
  const firstLoad = loading && data.key === null

  return (
    <div className="app">
      <AppHeader patientId={patientId} onPatientChange={onPatientChange}>
        <a className="button-secondary" href={hashFor(patientId, 'summary')}>
          Doctor summary
        </a>
      </AppHeader>

      <main className="layout">
        <SymptomForm patientId={patientId} onSaved={handleSaved} />

        <section className="card history" aria-labelledby="history-title" aria-busy={loading}>
          <div className="card-heading">
            <h2 id="history-title">Symptom history</h2>
            {!data.error && data.key && (
              <span className="muted">
                {data.logs.length} {data.logs.length === 1 ? 'entry' : 'entries'} · oldest first
              </span>
            )}
          </div>
          <Panel loading={firstLoad} error={data.error} onRetry={retry}>
            <SymptomTable logs={data.logs} highlightId={highlightId} />
          </Panel>
        </section>

        <section className="card trend" aria-labelledby="trend-title" aria-busy={loading}>
          <div className="card-heading">
            <h2 id="trend-title">Severity trend</h2>
            <span className="muted">Last 30 days</span>
          </div>
          <Panel loading={firstLoad} error={data.error} onRetry={retry}>
            <TrendChart points={data.trend} />
          </Panel>
        </section>
      </main>

      <footer className="app-footer muted">
        Patient <strong>{patientId}</strong> · Times shown in your local timezone
      </footer>
    </div>
  )
}

function Panel({ loading, error, onRetry, children }) {
  if (error) return <LoadError message={error} onRetry={onRetry} />
  if (loading) return <p className="empty-state">Loading…</p>
  return children
}
