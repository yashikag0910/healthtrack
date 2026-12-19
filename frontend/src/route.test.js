import { describe, expect, it } from 'vitest'
import { DEFAULT_PATIENT, hashFor, parseHash } from './route.js'

describe('parseHash', () => {
  it.each([
    ['', { patientId: DEFAULT_PATIENT, page: 'tracker' }],
    ['#/patient/p-001', { patientId: 'P-001', page: 'tracker' }],
    ['#/patient/BOB/summary', { patientId: 'BOB', page: 'summary' }],
    ['#/patient/BOB/summary/', { patientId: 'BOB', page: 'summary' }],
    ['#/patient/bad%20id/summary', { patientId: DEFAULT_PATIENT, page: 'tracker' }],
    ['#/patient/%E0%A4%A', { patientId: DEFAULT_PATIENT, page: 'tracker' }],
    ['#/somewhere-else', { patientId: DEFAULT_PATIENT, page: 'tracker' }],
  ])('%j', (hash, expected) => {
    expect(parseHash(hash)).toEqual(expected)
  })

  it('round-trips with hashFor', () => {
    expect(parseHash(hashFor('ALICE', 'summary'))).toEqual({ patientId: 'ALICE', page: 'summary' })
    expect(parseHash(hashFor('ALICE'))).toEqual({ patientId: 'ALICE', page: 'tracker' })
  })
})
