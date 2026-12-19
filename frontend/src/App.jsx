import { useEffect, useState } from 'react'
import { getLogs, getTrend } from './api.js'
import PatientPicker from './components/PatientPicker.jsx'
import SymptomForm from './components/SymptomForm.jsx'
import SymptomTable from './components/SymptomTable.jsx'
import TrendChart from './components/TrendChart.jsx'
import './App.css'

const DEFAULT_PATIENT = 'DEMO'
const EMPTY = { key: null, logs: [], trend: [], error: '' }

export default function App() {
  const [patientId, setPatientId] = useState(DEFAULT_PATIENT)
  // Bumped after each save (or retry), so the effect below re-fetches.
  const [version, setVersion] = useState(0)
  const [data, setData] = useState(EMPTY)
  const [highlightId, setHighlightId] = useState(null)

  // Each response is stored with the request it answers. Loading is simply
  // "the data on screen isn't for the current request yet".
  const requestKey = `${patientId}#${version}`
  const loading = data.key !== requestKey
  const showingOtherPatient = data.key !== null && !data.key.startsWith(`${patientId}#`)

  useEffect(() => {
    let stale = false
    Promise.all([getLogs(patientId), getTrend(patientId)])
      .then(([logs, trend]) => {
        if (!stale) setData({ key: requestKey, logs, trend: trend.points, error: '' })
      })
      .catch((error) => {
        // Drop old rows so another patient's logs never stay on screen.
        if (!stale) setData({ ...EMPTY, key: requestKey, error: error.message })
      })
    // A slow response for a previous patient must not overwrite the current one.
    return () => {
      stale = true
    }
  }, [patientId, requestKey])

  // Never show one patient's data under another patient's ID while loading.
  const view = showingOtherPatient ? EMPTY : data

  function handlePatientChange(nextId) {
    setHighlightId(null)
    setPatientId(nextId)
  }

  function handleSaved(log) {
    setHighlightId(log.id)
    setVersion((v) => v + 1)
  }

  const retry = () => setVersion((v) => v + 1)

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <img src="/favicon.svg" alt="" width="40" height="40" />
          <div>
            <h1>HealthTrack</h1>
            <p className="tagline">Log your symptoms and share the trend with your doctor.</p>
          </div>
        </div>
        <PatientPicker key={patientId} patientId={patientId} onChange={handlePatientChange} />
      </header>

      <main className="layout">
        <SymptomForm patientId={patientId} onSaved={handleSaved} />

        <section className="card history" aria-labelledby="history-title" aria-busy={loading}>
          <div className="card-heading">
            <h2 id="history-title">Symptom history</h2>
            {!view.error && view.key && (
              <span className="muted">
                {view.logs.length} {view.logs.length === 1 ? 'entry' : 'entries'} · oldest first
              </span>
            )}
          </div>
          <Panel loading={loading && !view.key} error={view.error} onRetry={retry}>
            <SymptomTable logs={view.logs} highlightId={highlightId} />
          </Panel>
        </section>

        <section className="card trend" aria-labelledby="trend-title" aria-busy={loading}>
          <div className="card-heading">
            <h2 id="trend-title">Severity trend</h2>
            <span className="muted">Last 30 days</span>
          </div>
          <Panel loading={loading && !view.key} error={view.error} onRetry={retry}>
            <TrendChart points={view.trend} />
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
  if (error) {
    return (
      <div className="load-error" role="alert">
        <p>{error}</p>
        <button type="button" className="button-secondary" onClick={onRetry}>
          Try again
        </button>
      </div>
    )
  }
  if (loading) return <p className="empty-state">Loading…</p>
  return children
}
