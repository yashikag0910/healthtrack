// Plain-language sentence for the "direction" section of the doctor summary.
export function describeChange(change) {
  if (!change) {
    return 'Not enough entries to compare: each half of the period needs at least one entry.'
  }
  const { earlier_average: earlier, recent_average: recent, direction } = change
  if (direction === 'improving') {
    return `Symptoms are getting milder: the average severity fell from ${earlier} in the first half of the period to ${recent} in the second half.`
  }
  if (direction === 'worsening') {
    return `Symptoms are getting worse: the average severity rose from ${earlier} in the first half of the period to ${recent} in the second half.`
  }
  return `Symptoms are about the same: the average severity was ${earlier} in the first half of the period and ${recent} in the second half.`
}
