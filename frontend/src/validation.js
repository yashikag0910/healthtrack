// Client-side checks that mirror the API's rules, so most mistakes are caught
// before a request is sent. The API still validates everything itself.

export const DESCRIPTION_MAX = 500
// Matches EARLIEST_TIMESTAMP in app/schemas.py.
export const EARLIEST_DATE = '1900-01-01T00:00'
export const PATIENT_ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/

export function validateEntry({ description, severity, occurredAt }, now = new Date()) {
  const errors = {}

  const text = description.trim()
  if (!text) errors.description = 'Please describe your symptom.'
  else if (text.length > DESCRIPTION_MAX)
    errors.description = `Keep it under ${DESCRIPTION_MAX} characters (currently ${text.length}).`

  const score = Number(severity)
  if (severity === '' || !Number.isInteger(score) || score < 1 || score > 10)
    errors.severity = 'Choose a severity from 1 to 10.'

  if (occurredAt) {
    const when = new Date(occurredAt)
    if (Number.isNaN(when.getTime())) errors.timestamp = 'Enter a valid date and time.'
    else if (when > now) errors.timestamp = 'That time is in the future.'
    else if (when < new Date(EARLIEST_DATE)) errors.timestamp = 'Enter a date from 1900 onwards.'
  }

  return errors
}

export function validatePatientId(value) {
  return PATIENT_ID_PATTERN.test(value.trim())
    ? ''
    : 'Use 1-32 letters, numbers, hyphens or underscores.'
}
