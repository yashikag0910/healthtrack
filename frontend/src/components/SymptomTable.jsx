import { useEffect, useRef } from 'react'
import { formatDateTime, severityLevel } from '../format.js'

// Rows stay in the API's order (oldest first), so the latest entry is at the
// bottom. After a save, the new row is scrolled into view and highlighted.
export default function SymptomTable({ logs, highlightId }) {
  const highlightRef = useRef(null)

  useEffect(() => {
    highlightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [highlightId, logs])

  if (logs.length === 0) {
    return <p className="empty-state">No symptoms logged yet. Your entries will appear here.</p>
  }

  return (
    <div className="table-scroll" tabIndex={0} aria-label="Symptom history, scrollable">
      <table className="symptom-table">
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Symptom</th>
            <th scope="col" className="col-severity">Severity</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((log) => {
            const isNew = log.id === highlightId
            return (
              <tr key={log.id} ref={isNew ? highlightRef : undefined} className={isNew ? 'row-new' : undefined}>
                <td className="col-when">
                  <time dateTime={log.timestamp}>{formatDateTime(log.timestamp)}</time>
                </td>
                {/* Rendered as text by React, so a description can never inject HTML. */}
                <td className="col-description">{log.description}</td>
                <td className="col-severity">
                  <span className={`severity-badge ${severityLevel(log.severity)}`}>
                    {log.severity}
                    <span className="visually-hidden"> out of 10</span>
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
