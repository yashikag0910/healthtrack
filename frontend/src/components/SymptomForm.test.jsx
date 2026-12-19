import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, mockFetch } from '../test/fetchMock.js'
import SymptomForm from './SymptomForm.jsx'

afterEach(() => vi.unstubAllGlobals())

function setup() {
  const onSaved = vi.fn()
  const user = userEvent.setup()
  render(<SymptomForm patientId="DEMO" onSaved={onSaved} />)
  const description = screen.getByLabelText(/what are you feeling/i)
  const submit = screen.getByRole('button', { name: /save entry/i })
  return { user, onSaved, description, submit }
}

const saved = { id: 7, patient_id: 'DEMO', description: 'Cough', severity: 4, timestamp: '2026-01-01T00:00:00Z' }

describe('SymptomForm', () => {
  it('saves a valid entry, shows the success message and clears the form', async () => {
    const fetch = mockFetch(() => jsonResponse(201, { message: 'Symptom logged successfully', data: saved }))
    const { user, onSaved, description, submit } = setup()

    await user.type(description, '  Cough  ')
    await user.click(screen.getByRole('radio', { name: '4' }))
    await user.click(submit)

    expect(await screen.findByText('Symptom logged successfully')).toBeInTheDocument()
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ description: 'Cough', severity: 4 })
    expect(onSaved).toHaveBeenCalledWith(saved)
    expect(description).toHaveValue('')
    expect(screen.getByRole('radio', { name: '4' })).not.toBeChecked()
  })

  it('blocks an empty description without calling the API', async () => {
    const fetch = mockFetch()
    const { user, description, submit } = setup()

    await user.type(description, '   ')
    await user.click(screen.getByRole('radio', { name: '5' }))
    await user.click(submit)

    expect(screen.getByText('Please describe your symptom.')).toBeInTheDocument()
    expect(description).toHaveAttribute('aria-invalid', 'true')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('requires a severity', async () => {
    mockFetch()
    const { user, description, submit } = setup()

    await user.type(description, 'Cough')
    await user.click(submit)

    expect(screen.getByText('Choose a severity from 1 to 10.')).toBeInTheDocument()
  })

  it('keeps the typed entry and explains when the server is unreachable', async () => {
    mockFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    const { user, onSaved, description, submit } = setup()

    await user.type(description, 'Sharp knee pain')
    await user.click(screen.getByRole('radio', { name: '6' }))
    await user.click(submit)

    expect(await screen.findByText(/couldn't reach the server/i)).toBeInTheDocument()
    expect(screen.getByText(/your entry has not been cleared/i)).toBeInTheDocument()
    expect(description).toHaveValue('Sharp knee pain')
    expect(screen.getByRole('radio', { name: '6' })).toBeChecked()
    expect(onSaved).not.toHaveBeenCalled()
    expect(submit).toBeEnabled()
  })

  it('shows server-side field errors next to the field', async () => {
    mockFetch(() =>
      jsonResponse(422, {
        message: 'Validation failed',
        errors: { timestamp: "Timestamp can't be in the future" },
      }),
    )
    const { user, description, submit } = setup()

    await user.type(description, 'Cough')
    await user.click(screen.getByRole('radio', { name: '3' }))
    await user.click(submit)

    expect(await screen.findByText("Timestamp can't be in the future")).toBeInTheDocument()
    expect(screen.getByLabelText(/when did it happen/i)).toHaveAttribute('aria-invalid', 'true')
  })

  it('disables the button while saving so an entry is not sent twice', async () => {
    let finish
    const fetch = mockFetch(() => new Promise((resolve) => (finish = resolve)))
    const { user, description, submit } = setup()

    await user.type(description, 'Cough')
    await user.click(screen.getByRole('radio', { name: '2' }))
    await user.click(submit)

    expect(screen.getByRole('button', { name: /saving/i })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: /saving/i }))
    expect(fetch).toHaveBeenCalledTimes(1)

    finish(await jsonResponse(201, { message: 'Symptom logged successfully', data: saved }))
    expect(await screen.findByRole('button', { name: /save entry/i })).toBeEnabled()
  })
})

describe('SymptomForm validation banner', () => {
  it('goes away once every highlighted field is fixed', async () => {
    mockFetch()
    const { user, description, submit } = setup()

    await user.click(submit)
    expect(screen.getByText('Please fix the highlighted fields.')).toBeInTheDocument()

    await user.type(description, 'Cough')
    expect(screen.getByText('Please fix the highlighted fields.')).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: '4' }))
    expect(screen.queryByText('Please fix the highlighted fields.')).not.toBeInTheDocument()
  })
})
