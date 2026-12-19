// End-to-end tests: the built React app served by the real FastAPI server,
// driven in a real browser. Run `npm run build` first, then `npm run e2e`.
import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

const PORT = 8123
// Use the project's virtualenv when it exists (local runs); CI has python on PATH.
const python = process.env.PYTHON ?? (existsSync('../.venv/bin/python') ? '.venv/bin/python' : 'python')

export default defineConfig({
  testDir: './e2e',
  // The tests share one database, so run them one at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // A throwaway database, re-seeded on every run, so results are repeatable.
    command: `cd .. && rm -f e2e.db && ${python} -m app.seed && ${python} -m uvicorn app.main:app --port ${PORT}`,
    env: { HEALTHTRACK_DATABASE_URL: 'sqlite:///./e2e.db' },
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
