import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import TrendChart from './TrendChart.jsx'

const day = (date, average, count) => ({ date, average, count })

describe('TrendChart', () => {
  it('explains that there is no trend yet when nothing was logged', () => {
    render(<TrendChart points={[day('2026-03-01', null, 0), day('2026-03-02', null, 0)]} />)

    expect(screen.getByText(/nothing logged in the last 30 days/i)).toBeInTheDocument()
    expect(screen.queryByRole('figure')).not.toBeInTheDocument()
  })

  it('shows the headline numbers and the chart when there is data', () => {
    const points = [day('2026-03-01', 2, 3), day('2026-03-02', null, 0), day('2026-03-03', 8, 1)]
    render(<TrendChart points={points} />)

    expect(screen.getByText('30-day average').nextSibling).toHaveTextContent('3.5')
    expect(screen.getByText('Days with entries').nextSibling).toHaveTextContent('2 / 3')
    expect(screen.getByText('Entries').nextSibling).toHaveTextContent('4')
    expect(screen.getByRole('figure')).toHaveAccessibleName(/2 days have entries/i)
    expect(screen.getByText(/not counted as 0/i)).toBeInTheDocument()
  })
})
