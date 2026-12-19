import { useId, useState } from 'react'
import { ApiError, createSymptom } from '../api.js'
import { toLocalInputValue } from '../format.js'
import { DESCRIPTION_MAX, EARLIEST_DATE, validateEntry } from '../validation.js'

const EMPTY = { description: '', severity: '', occurredAt: '' }
const SEVERITIES = Array.from({ length: 10 }, (_, i) => i + 1)

export default function SymptomForm({ patientId, onSaved }) {
  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState(null) // { kind: 'success' | 'error', text }
  const [saving, setSaving] = useState(false)
  // Latest selectable time for the picker; refreshed whenever it gets focus.
  const [maxTime, setMaxTime] = useState(() => toLocalInputValue(new Date()))
  const id = useId()

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }))
    // Clear a field's error as soon as the user changes it, and the
    // "fix the highlighted fields" banner once nothing is highlighted.
    const { [field === 'occurredAt' ? 'timestamp' : field]: _cleared, ...rest } = errors
    setErrors(rest)
    if (Object.keys(rest).length === 0 && status?.fromValidation) setStatus(null)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (saving) return

    const clientErrors = validateEntry(values)
    setErrors(clientErrors)
    if (Object.keys(clientErrors).length > 0) {
      setStatus({ kind: 'error', text: 'Please fix the highlighted fields.', fromValidation: true })
      return
    }

    const entry = { description: values.description.trim(), severity: Number(values.severity) }
    if (values.occurredAt) entry.timestamp = new Date(values.occurredAt).toISOString()

    setSaving(true)
    setStatus(null)
    try {
      const result = await createSymptom(patientId, entry)
      // Only clear the form once the entry is definitely saved.
      setValues(EMPTY)
      setStatus({ kind: 'success', text: result.message })
      onSaved(result.data)
    } catch (error) {
      const fields = error instanceof ApiError ? error.fields : {}
      setErrors(fields)
      // Errors not tied to a form field (patient ID, body) go in the status line.
      const general = fields.patient_id ?? fields.body
      setStatus({
        kind: 'error',
        text: general ?? `${error.message} Your entry has not been cleared.`,
      })
    } finally {
      setSaving(false)
    }
  }

  const describedBy = (field, extra) =>
    [extra, errors[field] && `${id}-${field}-error`].filter(Boolean).join(' ') || undefined

  return (
    <form className="card symptom-form" onSubmit={handleSubmit} noValidate aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>Log a symptom</h2>

      <div className={`field ${errors.description ? 'has-error' : ''}`}>
        <label htmlFor={`${id}-description`}>What are you feeling?</label>
        <textarea
          id={`${id}-description`}
          rows={3}
          placeholder="e.g. Throbbing headache behind my left eye"
          value={values.description}
          maxLength={DESCRIPTION_MAX + 50}
          onChange={(e) => update('description', e.target.value)}
          aria-invalid={Boolean(errors.description)}
          aria-describedby={describedBy('description', `${id}-description-count`)}
        />
        <div className="field-meta">
          <FieldError id={`${id}-description-error`} message={errors.description} />
          <span id={`${id}-description-count`} className="char-count">
            {values.description.trim().length}/{DESCRIPTION_MAX}
          </span>
        </div>
      </div>

      <fieldset
        className={`field severity-picker ${errors.severity ? 'has-error' : ''}`}
        aria-invalid={Boolean(errors.severity)}
        aria-describedby={describedBy('severity')}
      >
        <legend>
          Severity <span className="hint">1 = barely noticeable, 10 = worst imaginable</span>
        </legend>
        <div className="severity-options">
          {SEVERITIES.map((n) => (
            <label key={n} className={`severity-option level-${n}`}>
              <input
                type="radio"
                name={`${id}-severity`}
                value={n}
                checked={values.severity === String(n)}
                onChange={(e) => update('severity', e.target.value)}
              />
              <span>{n}</span>
            </label>
          ))}
        </div>
        <FieldError id={`${id}-severity-error`} message={errors.severity} />
      </fieldset>

      <div className={`field ${errors.timestamp ? 'has-error' : ''}`}>
        <label htmlFor={`${id}-when`}>
          When did it happen? <span className="hint">Leave empty for now</span>
        </label>
        <input
          id={`${id}-when`}
          type="datetime-local"
          value={values.occurredAt}
          min={EARLIEST_DATE}
          max={maxTime}
          onFocus={() => setMaxTime(toLocalInputValue(new Date()))}
          onChange={(e) => update('occurredAt', e.target.value)}
          aria-invalid={Boolean(errors.timestamp)}
          aria-describedby={describedBy('timestamp')}
        />
        <FieldError id={`${id}-timestamp-error`} message={errors.timestamp} />
      </div>

      <div className="form-footer">
        <button type="submit" className="button-primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save entry'}
        </button>
        <p className={`status ${status ? `status-${status.kind}` : ''}`} role="status" aria-live="polite">
          {status?.text}
        </p>
      </div>
    </form>
  )
}

function FieldError({ id, message }) {
  if (!message) return null
  return (
    <p id={id} className="field-error">
      {message}
    </p>
  )
}
