import PatientPicker from './PatientPicker.jsx'

export default function AppHeader({ patientId, onPatientChange, children }) {
  return (
    <header className="app-header no-print">
      <div className="brand">
        <img src="/favicon.svg" alt="" width="40" height="40" />
        <div>
          <h1>HealthTrack</h1>
          <p className="tagline">Log your symptoms and share the trend with your doctor.</p>
        </div>
      </div>
      <div className="header-actions">
        <PatientPicker key={patientId} patientId={patientId} onChange={onPatientChange} />
        {children}
      </div>
    </header>
  )
}
