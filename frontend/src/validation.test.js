import { describe, expect, it } from 'vitest'
import { validateEntry, validatePatientId } from './validation.js'

const valid = { description: 'Headache', severity: '5', occurredAt: '' }

describe('validateEntry', () => {
  it('accepts a valid entry', () => {
    expect(validateEntry(valid)).toEqual({})
  })

  it.each(['', '   ', '\n\t'])('rejects an empty description (%j)', (description) => {
    expect(validateEntry({ ...valid, description })).toHaveProperty('description')
  })

  it('rejects a description over 500 characters', () => {
    expect(validateEntry({ ...valid, description: 'x'.repeat(501) })).toHaveProperty('description')
  })

  it.each(['', '0', '11', '5.5'])('rejects severity %j', (severity) => {
    expect(validateEntry({ ...valid, severity })).toHaveProperty('severity')
  })

  it('rejects a time before 1900', () => {
    expect(validateEntry({ ...valid, occurredAt: '1899-12-31T23:59' })).toHaveProperty('timestamp')
    expect(validateEntry({ ...valid, occurredAt: '1900-01-01T00:00' })).toEqual({})
  })

  it('rejects a future time', () => {
    const now = new Date('2026-06-01T12:00:00')
    expect(validateEntry({ ...valid, occurredAt: '2026-06-01T13:00' }, now)).toHaveProperty('timestamp')
    expect(validateEntry({ ...valid, occurredAt: '2026-06-01T11:00' }, now)).toEqual({})
  })
})

describe('validatePatientId', () => {
  it.each(['DEMO', 'p-001', 'a_b'])('accepts %j', (id) => expect(validatePatientId(id)).toBe(''))
  it.each(['', 'has space', 'x'.repeat(33), '<script>'])('rejects %j', (id) =>
    expect(validatePatientId(id)).not.toBe(''),
  )
})
