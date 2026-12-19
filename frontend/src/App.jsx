import { useEffect, useState } from 'react'
import { getLogs } from './api.js'
import PatientPicker from './components/PatientPicker.jsx'
import SymptomForm from './components/SymptomForm.jsx'
import SymptomTable from './components/SymptomTable.jsx'
import './App.css'

const DEFAULT_PATIENT = 'DEMO'

export default function App() {
  const [patientId, setPatientId] = useState(DEFAULT_PATIENT)
  // Bumped after each save, so the effect below re-fetches.
  const [version, setVersion] = useState(0)
  const [data, setData] = useState({ status: 'loading', logs: [], error: '' })
  const [highlightId, setHighlightId] = useState(null)

  useEffect(() => {
    let stale = false
    setData((current) => ({ ...current, status: 'loading' }))
    getLogs(patientId)
      .then((logs) => {
        if (!stale) setData({ status: 'ready', logs, error: '' })
      })
      .catch((error) => {
        // Clear old rows so another patient's logs never stay on screen.
        if (!stale) setData({ status: 'error', logs: [], error: error.message })
      })
    // A slow response for a previous patient must not overwrite the current one.
    return () => {
      stale = true
    }
  }, [patientId, version])

  function handlePatientChange(nextId) {
    setHighlightId(null)
    setPatientId(nextId)
  }

  function handleSaved(log) {
    setHighlightId(log.id)
    setVersion((v) => v + 1)
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <img src="/favicon.svg" alt="" width="36" height="36" />
          <div>
            <h1>HealthTrack</h1>
            <p className="tagline">Log your symptoms and share the trend with your doctor.</p>
          </div>
        </div>
        <PatientPicker key={patientId} patientId={patientId} onChange={handlePatientChange} />
      </header>

      <main className="layout">
        <SymptomForm patientId={patientId} onSaved={handleSaved} />

        <section className="card history" aria-labelledby="history-title" aria-busy={data.status === 'loading'}>
          <div className="card-heading">
            <h2 id="history-title">Symptom history</h2>
            <span className="muted">
              {data.status === 'ready' && `${data.logs.length} ${data.logs.length === 1 ? 'entry' : 'entries'} · oldest first`}
            </span>
          </div>
          {data.status === 'error' ? (
            <LoadError message={data.error} onRetry={() => setVersion((v) => v + 1)} />
          ) : data.status === 'loading' && data.logs.length === 0 ? (
            <p className="empty-state">Loading…</p>
          ) : (
            <SymptomTable logs={data.logs} highlightId={highlightId} />
          )}
        </section>
      </main>
    </div>
  )
}

function LoadError({ message, onRetry }) {
  return (
    <div className="load-error" role="alert">
      <p>{message}</p>
      <button type="button" className="button-secondary" onClick={onRetry}>Try again</button>
    </div>
  )
}
