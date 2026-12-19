import { useId, useState } from 'react'
import { validatePatientId } from '../validation.js'

// There is no login in this app, so the patient ID is chosen here. The change
// is applied on submit rather than on every keystroke, so typing "P0" on the
// way to "P001" doesn't fetch another patient's data.
export default function PatientPicker({ patientId, onChange }) {
  const [draft, setDraft] = useState(patientId)
  const [error, setError] = useState('')
  const id = useId()

  function handleSubmit(event) {
    event.preventDefault()
    const message = validatePatientId(draft)
    setError(message)
    if (!message) onChange(draft.trim().toUpperCase())
  }

  return (
    <form className="patient-picker" onSubmit={handleSubmit} noValidate>
      <label htmlFor={`${id}-patient`}>Patient ID</label>
      <div className="patient-picker-row">
        <input
          id={`${id}-patient`}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            setError('')
          }}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-patient-error` : undefined}
        />
        <button type="submit" className="button-secondary">
          Switch patient
        </button>
      </div>
      {error && <p id={`${id}-patient-error`} className="field-error">{error}</p>}
    </form>
  )
}
