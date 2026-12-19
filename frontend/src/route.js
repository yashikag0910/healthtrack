// The page and patient live in the URL hash, so a summary can be bookmarked
// or reopened after a reload:
//   #/patient/DEMO           tracker for DEMO
//   #/patient/DEMO/summary   doctor summary for DEMO
// Anything else (including an invalid patient ID) falls back to the demo tracker.

import { useEffect, useState } from 'react'
import { validatePatientId } from './validation.js'

export const DEFAULT_PATIENT = 'DEMO'

export function parseHash(hash) {
  const match = /^#\/patient\/([^/]+)(\/summary)?\/?$/.exec(hash)
  if (match) {
    let patientId = ''
    try {
      patientId = decodeURIComponent(match[1])
    } catch {
      // malformed %-escape: fall through to the default
    }
    if (!validatePatientId(patientId)) {
      return { patientId: patientId.toUpperCase(), page: match[2] ? 'summary' : 'tracker' }
    }
  }
  return { patientId: DEFAULT_PATIENT, page: 'tracker' }
}

export function hashFor(patientId, page = 'tracker') {
  const base = `#/patient/${encodeURIComponent(patientId)}`
  return page === 'summary' ? `${base}/summary` : base
}

export function useRoute() {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const onChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return parseHash(hash)
}
