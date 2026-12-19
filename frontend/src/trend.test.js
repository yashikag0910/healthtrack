import { describe, expect, it } from 'vitest'
import { formatDay } from './format.js'
import { summarize } from './trend.js'

describe('summarize', () => {
  it('weights the overall average by entries, not days', () => {
    const points = [
      { date: '2026-03-01', average: 2, count: 3 },
      { date: '2026-03-02', average: null, count: 0 },
      { date: '2026-03-03', average: 8, count: 1 },
    ]
    // (2*3 + 8*1) / 4 = 3.5, whereas averaging the two days would give 5.
    expect(summarize(points)).toEqual({ daysLogged: 2, entries: 4, overallAverage: 3.5 })
  })

  it('has no average when nothing was logged', () => {
    expect(summarize([{ date: '2026-03-01', average: null, count: 0 }])).toEqual({
      daysLogged: 0, entries: 0, overallAverage: null,
    })
  })
})

describe('formatDay', () => {
  it('formats the calendar date without shifting it by timezone', () => {
    expect(formatDay('2026-03-07')).toBe('7 Mar')
    expect(formatDay('2026-12-31')).toBe('31 Dec')
  })
})
