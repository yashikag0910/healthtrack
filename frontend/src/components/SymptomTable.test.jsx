import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import SymptomTable from './SymptomTable.jsx'

const logs = [
  { id: 1, description: 'Older entry', severity: 2, timestamp: '2026-01-01T08:00:00Z' },
  { id: 2, description: 'Newer entry', severity: 9, timestamp: '2026-01-02T08:00:00Z' },
]

describe('SymptomTable', () => {
  it('shows an empty state when there are no logs', () => {
    render(<SymptomTable logs={[]} />)
    expect(screen.getByText(/no symptoms logged yet/i)).toBeInTheDocument()
  })

  it('keeps the API order, so the latest entry is the last row', () => {
    render(<SymptomTable logs={logs} />)
    const rows = screen.getAllByRole('row').slice(1)
    expect(within(rows[0]).getByText('Older entry')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Newer entry')).toBeInTheDocument()
  })

  it('renders descriptions as text, never as HTML', () => {
    const attack = '<img src=x onerror="alert(1)">'
    const { container } = render(<SymptomTable logs={[{ ...logs[0], description: attack }]} />)

    expect(screen.getByText(attack)).toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
  })

  it('highlights the newly saved row', () => {
    render(<SymptomTable logs={logs} highlightId={2} />)
    expect(screen.getByText('Newer entry').closest('tr')).toHaveClass('row-new')
  })
})
