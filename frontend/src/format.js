// Display helpers shared by the table and the chart.

const dateTime = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

const dateOnly = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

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

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// "2026-03-07" -> "7 Mar". Parsed by hand: new Date("2026-03-07") is UTC
// midnight, which shows as 6 Mar in any timezone west of UTC.
export function formatDay(isoDate) {
  const [, month, day] = isoDate.split('-').map(Number)
  return `${day} ${MONTHS[month - 1]}`
}

// "2026-03-07" -> "7 Mar 2026", with the same timezone-safe parsing.
export function formatLongDay(isoDate) {
  return `${formatDay(isoDate)} ${isoDate.slice(0, 4)}`
}

export function formatDate(isoString) {
  return dateOnly.format(new Date(isoString))
}
