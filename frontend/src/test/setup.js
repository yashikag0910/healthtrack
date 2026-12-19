import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  // The page and patient live in the URL hash; start every test on the default.
  window.history.replaceState(null, '', '/')
})

// jsdom doesn't implement scrolling.
Element.prototype.scrollIntoView = () => {}
