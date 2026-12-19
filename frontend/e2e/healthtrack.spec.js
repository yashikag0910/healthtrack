import { expect, test } from '@playwright/test'

// Each test that writes data uses its own patient, so tests don't affect each
// other. DEMO is only read: it holds the 12 seeded entries.
const historyRows = (page) => page.getByRole('region', { name: 'Symptom history' }).locator('tbody tr')

async function openPatient(page, patientId) {
  await page.goto(`/#/patient/${patientId}`)
  await expect(page.getByRole('heading', { name: 'Symptom history' })).toBeVisible()
}

async function fillEntry(page, description, severity) {
  await page.getByLabel('What are you feeling?').fill(description)
  await page.getByRole('radio', { name: String(severity), exact: true }).check({ force: true })
}

test('shows the seeded history oldest first, with a 30-day chart', async ({ page }) => {
  await openPatient(page, 'DEMO')

  await expect(historyRows(page)).toHaveCount(12)
  const times = await historyRows(page).locator('time').evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('datetime')),
  )
  expect(times).toEqual([...times].sort())
  await expect(page.getByRole('figure')).toBeVisible()
})

test('logs a symptom and shows it as the last row', async ({ page }) => {
  await openPatient(page, 'E2E-SAVE')
  await expect(page.getByText('No symptoms logged yet')).toBeVisible()

  await fillEntry(page, 'Earlier headache', 4)
  await page.getByLabel('When did it happen?').fill('2026-01-05T09:30')
  await page.getByRole('button', { name: 'Save entry' }).click()
  await expect(page.getByRole('status')).toHaveText('Symptom logged successfully')

  await fillEntry(page, 'Sore throat', 6)
  await page.getByRole('button', { name: 'Save entry' }).click()
  await expect(historyRows(page)).toHaveCount(2)

  await expect(historyRows(page).last()).toContainText('Sore throat')
  await expect(historyRows(page).first()).toContainText('Earlier headache')
  await expect(page.getByLabel('What are you feeling?')).toHaveValue('')
})

test('blocks an empty description before sending anything', async ({ page }) => {
  await openPatient(page, 'E2E-EMPTY')
  let posted = false
  page.on('request', (request) => {
    if (request.method() === 'POST') posted = true
  })

  await fillEntry(page, '    ', 5)
  await page.getByRole('button', { name: 'Save entry' }).click()

  await expect(page.getByText('Please describe your symptom.')).toBeVisible()
  expect(posted).toBe(false)
})

test('keeps the entry when the server is unreachable, then saves on retry', async ({ page }) => {
  await openPatient(page, 'E2E-OFFLINE')
  // Simulate the network dropping for the submission only.
  await page.route('**/api/patients/*/symptoms', (route) =>
    route.request().method() === 'POST' ? route.abort('connectionrefused') : route.continue(),
  )

  await fillEntry(page, 'Dizzy after standing up', 7)
  await page.getByRole('button', { name: 'Save entry' }).click()

  await expect(page.getByRole('status')).toContainText("Couldn't reach the server")
  await expect(page.getByLabel('What are you feeling?')).toHaveValue('Dizzy after standing up')
  await expect(page.getByRole('radio', { name: '7', exact: true })).toBeChecked()

  await page.unroute('**/api/patients/*/symptoms')
  await page.getByRole('button', { name: 'Save entry' }).click()
  await expect(page.getByRole('status')).toHaveText('Symptom logged successfully')
  await expect(historyRows(page)).toHaveCount(1)
})

test('the API rejects invalid input on its own', async ({ request }) => {
  const response = await request.post('/api/patients/E2E-API/symptoms', {
    data: { description: '   ', severity: 11 },
  })

  expect(response.status()).toBe(422)
  expect(await response.json()).toEqual({
    message: 'Validation failed',
    errors: {
      description: "Description can't be empty",
      severity: 'Severity must be a whole number from 1 to 10',
    },
  })
})

test('opens a printable doctor summary', async ({ page }) => {
  await openPatient(page, 'DEMO')
  await page.getByRole('link', { name: 'Doctor summary' }).click()

  await expect(page).toHaveURL(/#\/patient\/DEMO\/summary$/)
  await expect(page.getByRole('heading', { name: 'Patient DEMO' })).toBeVisible()
  await expect(page.getByText(/Symptoms are getting (milder|worse)|about the same/)).toBeVisible()
  const recurring = page.getByRole('region', { name: 'Recurring symptoms' })
  await expect(recurring.getByRole('row', { name: /Lower back pain/ })).toContainText('2')

  // Survives a reload, because the page and patient are in the URL.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Patient DEMO' })).toBeVisible()

  // When printed, only the report shows.
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('button', { name: /print or save as pdf/i })).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Patient DEMO' })).toBeVisible()
})
