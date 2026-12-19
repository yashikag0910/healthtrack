// Headline numbers for the trend card, weighted by entries rather than days.
export function summarize(points) {
  const logged = points.filter((p) => p.average !== null)
  const entries = logged.reduce((sum, p) => sum + p.count, 0)
  const total = logged.reduce((sum, p) => sum + p.average * p.count, 0)
  return {
    daysLogged: logged.length,
    entries,
    overallAverage: entries ? Math.round((total / entries) * 10) / 10 : null,
  }
}
