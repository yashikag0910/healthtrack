import { describe, expect, it } from 'vitest'
import { describeChange } from './summaryText.js'

const change = (direction, earlier, recent) => ({
  direction,
  earlier_average: earlier,
  recent_average: recent,
  difference: recent - earlier,
})

describe('describeChange', () => {
  it('explains when there is nothing to compare', () => {
    expect(describeChange(null)).toMatch(/not enough entries/i)
  })

  it.each([
    ['improving', 6.5, 3, /getting milder.*fell from 6.5.*to 3/],
    ['worsening', 2, 7, /getting worse.*rose from 2.*to 7/],
    ['stable', 4, 4.2, /about the same.*4.*4.2/],
  ])('%s', (direction, earlier, recent, pattern) => {
    expect(describeChange(change(direction, earlier, recent))).toMatch(pattern)
  })
})
