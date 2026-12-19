// Display helpers shared by the table and the chart.

const dateTime = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

// The API always returns UTC with a "Z", so this shows the user's local time.
export function formatDateTime(isoString) {
  return dateTime.format(new Date(isoString))
}

export function severityLevel(severity) {
  if (severity <= 3) return 'mild'
  if (severity <= 6) return 'moderate'
  return 'severe'
}

// Value for <input type="datetime-local"> limits: local time, no seconds.
export function toLocalInputValue(date) {
  const offsetMs = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16)
}
