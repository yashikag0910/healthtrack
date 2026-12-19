# HealthTrack: Patient Symptom Tracker

Patients log symptoms with a severity from 1 to 10, see their history in a table, follow a 30-day severity trend, and print a one-page summary for their doctor.

- **Backend:** FastAPI, SQLAlchemy 2, SQLite, Pydantic v2
- **Frontend:** React 19 (Vite), Recharts
- **Tests:** pytest (81 tests), Vitest with Testing Library (65 tests) and Playwright end-to-end (6 tests), all run in GitHub Actions. Line coverage is 97% (backend) and 97% (frontend).

![HealthTrack: symptom form, history table and 30-day severity trend](docs/screenshot.png)

## Requirements coverage

| Requirement | Where |
| --- | --- |
| **Must:** data model with patient ID, description, severity (1-10) and timestamp | `app/models.py` (`SymptomLog`) |
| **Must:** endpoint to submit entries, rejecting empty descriptions and severity outside 1-10 | `POST /api/patients/{patient_id}/symptoms`: `app/routes.py`, rules in `app/schemas.py` |
| **Must:** get all logs for a patient, sorted by timestamp | `GET /api/patients/{patient_id}/symptoms`: `app/repository.py` (`list_logs`) |
| **Should:** front end to log symptoms and view them in a table | `frontend/src/components/SymptomForm.jsx`, `SymptomTable.jsx` |
| **Should:** front-end handling of submission failures | `frontend/src/api.js` (`ApiError`), `SymptomForm.jsx` |
| **Could:** line chart of severity over time | `GET /api/patients/{patient_id}/severity-trend`, `app/trends.py`, `frontend/src/components/TrendChart.jsx` |
| *Beyond the list:* insights for healthcare providers (from the brief's summary) | Printable doctor summary: `GET /api/patients/{patient_id}/summary`, `app/summary.py`, `frontend/src/components/DoctorSummary.jsx` |

### Doctor summary

**Doctor summary** opens a one-page report of the last 30 days. It covers totals, whether symptoms got milder or worse, the chart, the most severe entries, recurring symptoms and every entry. **Print or save as PDF** prints it without the app's controls.

![Doctor summary: totals, direction of change, trend, worst entries and recurring symptoms](docs/summary.png)

## Setup and run

You need **Python 3.11+** and **Node 20.19+**. I built and tested it with Python 3.13 and Node 26.

```bash
git clone https://github.com/yashikag0910/healthtrack.git && cd healthtrack

# Backend
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt   # or requirements.txt to only run the app

# Frontend (built once; FastAPI serves the result)
cd frontend && npm install && npm run build && cd ..

# Optional: 12 demo entries over the last 30 days for patient DEMO
python -m app.seed

# Start
uvicorn app.main:app
```

Open **http://localhost:8000** for the app, or **http://localhost:8000/docs** for interactive API docs.

The database is a SQLite file, `healthtrack.db`, created on first start. To use a different file, set `HEALTHTRACK_DATABASE_URL`, for example `sqlite:///./other.db`.

### Front-end development with hot reload

```bash
uvicorn app.main:app --reload       # terminal 1
cd frontend && npm run dev          # terminal 2, then open http://localhost:5173
```

Vite proxies `/api` to port 8000, so no CORS setup is needed.

### Tests

```bash
python -m pytest -v                       # backend tests
python -m pytest --cov=app                # ...with a coverage report
ruff check . && ruff format --check .     # backend lint

cd frontend
npm test                                  # frontend tests
npm run coverage                          # ...with a coverage report (HTML in frontend/coverage/)
npm run lint                              # frontend lint

npm run build && npm run e2e              # end-to-end tests in a real browser
```

The end-to-end tests start their own server on port 8123 with a fresh, seeded `e2e.db`, so they don't touch your data. The first run needs a browser: `npx playwright install chromium`.

The few lines without coverage are the production database session (tests swap in an in-memory database), app startup, and the seed script's command-line entry point.

## API

All endpoints are under `/api/patients/{patient_id}`. A patient ID is 1-32 letters, digits, `-` or `_`. It is case-insensitive: `p001` and `P001` are the same patient.

### `POST /symptoms`: log a symptom

```bash
curl -X POST localhost:8000/api/patients/DEMO/symptoms \
  -H 'Content-Type: application/json' \
  -d '{"description": "Throbbing headache", "severity": 7, "timestamp": "2026-12-18T09:30:00+05:30"}'
```

| Field | Rule |
| --- | --- |
| `description` | Required. Trimmed, then 1-500 characters, so `"   "` counts as empty. |
| `severity` | Required. A JSON integer from 1 to 10. `"7"`, `7.5`, `7.0` and `true` are rejected. |
| `timestamp` | Optional, defaults to now. ISO 8601 **with an offset**, from 1 January 1900 to at most 5 minutes in the future. |

On success it returns **201**:

```json
{
  "message": "Symptom logged successfully",
  "data": { "id": 13, "patient_id": "DEMO", "description": "Throbbing headache", "severity": 7,
            "timestamp": "2026-12-18T04:00:00Z", "created_at": "2026-12-19T08:15:02Z" }
}
```

Invalid input returns **422**, with one message per field:

```json
{ "message": "Validation failed",
  "errors": { "description": "Description can't be empty",
              "severity": "Severity must be a whole number from 1 to 10" } }
```

Malformed JSON returns `{"message": "Malformed JSON", "errors": {"body": "..."}}`. An unexpected error returns a generic JSON 500 and logs the details only on the server.

### `GET /symptoms`: patient history

This returns `{"data": [...]}`, the same envelope as POST, with logs sorted by `timestamp` ascending (oldest first). Entries with the same timestamp are ordered by `id`, which is the order they were logged in. An unknown patient returns `{"data": []}`.

### `GET /severity-trend?tz=Asia/Kolkata`: chart data

This returns 30 points, one per day ending today in the given IANA timezone (default `UTC`):

```json
{ "timezone": "Asia/Kolkata", "days": 30,
  "points": [ { "date": "2026-11-20", "average": null, "count": 0 },
              { "date": "2026-11-21", "average": 5.5, "count": 2 } ] }
```

An unknown timezone returns 422.

### `GET /summary?tz=Asia/Kolkata`: doctor summary

This returns the last 30 days as one report:

| Key | Contents |
| --- | --- |
| `period`, `generated_at` | The 30 local days covered, and when the report was made |
| `totals` | Entries, days with entries, average and highest severity |
| `change` | Average of the first 15 days against the last 15, with `direction`: `improving`, `worsening` or `stable` (a change under 0.5). `null` if either half has no entries. |
| `worst_entries` | The 3 most severe entries; the most recent first among equal severities |
| `recurring_symptoms` | Descriptions logged at least twice, matched ignoring case, spacing and trailing punctuation |
| `entries` | Every entry in the period, oldest first |

## Project structure

```
app/
  main.py         App setup: lifespan, error handlers, router, serves frontend/dist
  database.py     Engine, session dependency, UtcDateTime column type
  models.py       SymptomLog table, CHECK constraint, index
  schemas.py      Input types with their rules and error messages; response models
  errors.py       Reshapes validation errors into {"message", "errors"}; handles 500s
  repository.py   Every database query
  routes.py       Thin HTTP layer: parse, call repository/trends/summary, shape response
  trends.py       Daily averaging, pure Python with no database or HTTP
  summary.py      Doctor summary rules, pure Python with no database or HTTP
  clock.py        "Now" as a dependency, so tests can freeze it
  seed.py         Demo data (python -m app.seed)
tests/            pytest: create, list, trends, summary, database, seed, errors
frontend/
  src/
    api.js          Every fetch call; one ApiError type for all failures
    route.js        Page and patient from the URL hash (#/patient/DEMO/summary)
    validation.js   Client-side checks that mirror the API rules
    format.js       Date and severity display helpers
    trend.js        Headline numbers for the trend card
    summaryText.js  Plain-language sentence for the change in severity
    App.jsx         Router: picks Tracker or DoctorSummary from the URL
    components/     Tracker, DoctorSummary, AppHeader, PatientPicker, SymptomForm,
                    SymptomTable, TrendChart, LoadError
  e2e/            Playwright browser tests
.github/workflows/ci.yml   Backend, frontend and end-to-end jobs
```

A request goes **route → schema validation → repository → model/SQLite**. Each layer has one job. That lets the averaging and summary logic be tested without a database, and the routes stay a few lines each.

## Key decisions

- **FastAPI and Pydantic, with messages next to the rules.** Each input type in `schemas.py` (`PatientId`, `Description`, `Severity`, `Timestamp`, `TimezoneName`) declares its rules and its user-facing error messages together, through a small `friendly()` wrapper. FastAPI applies them and documents them in `/docs`. `errors.py` only reshapes Pydantic's error list into one message per field, without knowing any field names, so the form can show each message beside its input.
- **SQLite.** It needs no setup and fits a single-user demo. All queries go through SQLAlchemy in `repository.py`, so moving to Postgres mostly means changing the connection URL.
- **Timestamps stored in UTC.** SQLite has no timezone-aware datetime type: an aware datetime loses its offset when saved and comes back naive. The browser then reads it as local time and shows entries 5.5 hours off in IST. The `UtcDateTime` column type in `database.py` converts to UTC on write and attaches UTC on read, so the API always returns times ending in `Z`. The API also refuses timestamps without an offset, because their meaning would be ambiguous.
- **Strict validation.** Severity uses Pydantic's strict mode. Without it, `"7"` and `true` would quietly become `7` and `1`. Descriptions are trimmed before the length check. Timestamps must fall between 1900 and now: a year-one timestamp with an offset used to overflow during the UTC conversion and return a 500. The database has a `CHECK (severity BETWEEN 1 AND 10)` constraint as a second guard, in case any other code path writes to it.
- **Ascending order.** Oldest-first reads as a timeline and matches the chart's direction. The newest entry appears at the bottom of the table, and the table scrolls to it after a save.
- **The trend is calculated on the server.** The averaging lives in `trends.py`, and pytest covers its edge cases:
  - Days without entries are `null`, not `0`. A zero would look like a symptom-free day. The chart joins the logged days across the gaps.
  - Days are grouped by the **patient's local day**. The browser sends its timezone, because an entry at 2 a.m. in India belongs to the previous day in UTC.
  - Each point includes its entry count, which the tooltip shows. An average of 8 from one entry means less than an 8 from six.
  - The y-axis is fixed at 0-10, and the line is drawn as straight segments, because a smoothed curve would suggest values that were never logged.
- **"Now" is injected.** The trend and summary endpoints get the current time from a `utc_now` dependency instead of calling `datetime.now()`. Tests pin it, so they check exact dates and window edges instead of skipping checks when run near midnight.
- **A doctor summary, not only a chart.** The brief describes giving healthcare providers insight. The summary turns the logs into what a doctor would ask first: how often, how bad, better or worse, and what keeps coming back. It's a print-friendly page, so a PDF needs no extra library. The rules live in `summary.py`.
- **The page is in the URL.** `#/patient/DEMO/summary` names the patient and the page, so a summary survives a reload and can be bookmarked. A hash route needs no router library and no server changes. Each page is keyed by patient ID, so switching patient starts from clean state.
- **React.** The page has three parts that react to the same data: the form, the table and the chart. React keeps that in sync, and descriptions are escaped by default, so a description can't inject HTML. There is a test for this. FastAPI serves the production build, so the app still runs with one command.
- **Front-end error handling.** All network code is in `api.js`. Every failure (offline, an 8-second timeout, 422, 500, or a non-JSON response) becomes an `ApiError` with a message that is safe to show. The form clears only after a confirmed save, keeps the typed input after a failure, and disables the button while saving to prevent duplicate entries. `Tracker.jsx` tags each response with the request it answers, so a late response from an earlier request can't overwrite a newer one.

## Known limitations

- **No authentication.** The brief excluded it, but anyone who knows a patient ID can read or add that patient's logs. In production, the patient would come from an authenticated session, never from the URL.
- **The daily average mixes symptoms.** A headache rated 8 and a cough rated 2 average to 5. The brief asks for one severity trend. A next step would be a symptom category field and a line per category.
- **No editing or deleting entries.**
- **An unknown patient returns `{"data": []}`, not 404.** There is no patients table to check against, so a new patient and a mistyped ID look the same.
- **SQLite.** It handles one writer at a time, which is fine here. A multi-user deployment would use Postgres with Alembic migrations, since the schema is currently created with `create_all`.
- **No pagination.** The history endpoint returns every entry. Pagination would be needed once a patient has thousands.
- **Recurring symptoms are matched on wording.** "Mild headache" and "mild headache." match, but "headache" and "migraine" don't. A symptom category field would fix this along with the mixed averages.
- **The change in severity is a simple comparison.** It compares the first 15 days with the last 15. With few entries it can swing on one bad day, so the summary also shows every entry.

## AI usage
AI Usage
Tools: Claude (Anthropic) — Claude app and Claude Code, used strictly as an execution and review assistant under my direction.
What I did
Architecture & implementation plan: Designed the full implementation plan—stack selection (React + backend), data model, API contract, edge cases to test, build order, and demo video outline.
Requirements & direction: Defined the acceptance criteria, made the final framework choices, and steered every iteration from scoping through deployment.
Quality bar & refinement: Evaluated the build against the scoring criteria and directed the additions for the doctor summary, Playwright E2E coverage, and two targeted refactors on a separate branch (injecting the clock for deterministic time handling and co-locating error messages with their validation rules).
Final review & verification: Audited the implementation, ran the app locally across core and failure-mode flows, and signed off on all fixes before submission.
How AI Assisted
Implementation: Translated my plan and specifications into code across the backend (app/), React frontend, CSS, CI workflow, test suites (tests/, frontend/src/**/*.test.*, frontend/e2e/), and README, committing one step at a time.
Automated testing & debugging: Executed both test suites and exercised key browser flows (seeded history, empty submit, valid submit, and backend-down state). This helped surface and fix stale validation messages after input corrections, odd local-time demo seeds, and a 500 error on year-one timestamps (now rejected with 422).
