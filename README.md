# HealthTrack: Patient Symptom Tracker

Patients log symptoms with a severity from 1 to 10, see their history in a table, and follow a 30-day severity trend to share with their doctor.

- **Backend:** FastAPI, SQLAlchemy 2, SQLite, Pydantic v2
- **Frontend:** React 19 (Vite), Recharts
- **Tests:** pytest (59 tests, 95% line coverage) and Vitest with Testing Library (44 tests, 97% line coverage), run in GitHub Actions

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

## Setup and run

You need **Python 3.11+** and **Node 20.19+**. I built and tested it with Python 3.13 and Node 26.

```bash
git clone <repo-url> healthtrack && cd healthtrack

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
```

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
| `timestamp` | Optional, defaults to now. ISO 8601 **with an offset**, at most 5 minutes in the future. |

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

This returns an array of logs sorted by `timestamp` ascending (oldest first). Entries with the same timestamp are ordered by `id`, which is the order they were logged in. An unknown patient returns `[]`.

### `GET /severity-trend?tz=Asia/Kolkata`: chart data

This returns 30 points, one per day ending today in the given IANA timezone (default `UTC`):

```json
{ "timezone": "Asia/Kolkata", "days": 30,
  "points": [ { "date": "2026-11-20", "average": null, "count": 0 },
              { "date": "2026-11-21", "average": 5.5, "count": 2 } ] }
```

An unknown timezone returns 422.

## Project structure

```
app/
  main.py         App setup: lifespan, error handlers, router, serves frontend/dist
  database.py     Engine, session dependency, UtcDateTime column type
  models.py       SymptomLog table, CHECK constraint, index
  schemas.py      Pydantic request/response models and validation rules
  errors.py       Turns validation errors into {"message", "errors"} and handles 500s
  repository.py   Every database query
  routes.py       Thin HTTP layer: parse, call repository/trends, shape response
  trends.py       Daily averaging, pure Python with no database or HTTP
  seed.py         Demo data (python -m app.seed)
tests/            pytest: create, list, trends, errors
frontend/src/
  api.js          Every fetch call; one ApiError type for all failures
  validation.js   Client-side checks that mirror the API rules
  format.js       Date and severity display helpers
  trend.js        Headline numbers for the trend card
  App.jsx         Patient selection and data loading
  components/     PatientPicker, SymptomForm, SymptomTable, TrendChart
.github/workflows/ci.yml
```

A request goes **route → schema validation → repository → model/SQLite**. Each layer has one job. That lets the averaging logic be tested without a database, and the routes stay a few lines each.

## Key decisions

- **FastAPI and Pydantic.** Validation rules are declared once in `schemas.py`, and FastAPI applies them and documents them in `/docs`. A custom handler in `errors.py` replaces the default 422 body, a list of Pydantic error objects, with one readable message per field. The form can show that message next to the input it belongs to.
- **SQLite.** It needs no setup and fits a single-user demo. All queries go through SQLAlchemy in `repository.py`, so moving to Postgres mostly means changing the connection URL.
- **Timestamps stored in UTC.** SQLite has no timezone-aware datetime type: an aware datetime loses its offset when saved and comes back naive. The browser then reads it as local time and shows entries 5.5 hours off in IST. The `UtcDateTime` column type in `database.py` converts to UTC on write and attaches UTC on read, so the API always returns times ending in `Z`. The API also refuses timestamps without an offset, because their meaning would be ambiguous.
- **Strict validation.** Severity uses Pydantic's strict mode. Without it, `"7"` and `true` would quietly become `7` and `1`. Descriptions are trimmed before the length check. The database has a `CHECK (severity BETWEEN 1 AND 10)` constraint as a second guard, in case any other code path writes to it.
- **Ascending order.** Oldest-first reads as a timeline and matches the chart's direction. The newest entry appears at the bottom of the table, and the table scrolls to it after a save.
- **The trend is calculated on the server.** The averaging lives in `trends.py`, and pytest covers its edge cases:
  - Days without entries are `null`, not `0`. A zero would look like a symptom-free day. The chart joins the logged days across the gaps.
  - Days are grouped by the **patient's local day**. The browser sends its timezone, because an entry at 2 a.m. in India belongs to the previous day in UTC.
  - Each point includes its entry count, which the tooltip shows. An average of 8 from one entry means less than an 8 from six.
  - The y-axis is fixed at 0-10, and the line is drawn as straight segments, because a smoothed curve would suggest values that were never logged.
- **React.** The page has three parts that react to the same data: the form, the table and the chart. React keeps that in sync, and descriptions are escaped by default, so a description can't inject HTML. There is a test for this. FastAPI serves the production build, so the app still runs with one command.
- **Front-end error handling.** All network code is in `api.js`. Every failure (offline, an 8-second timeout, 422, 500, or a non-JSON response) becomes an `ApiError` with a message that is safe to show. The form clears only after a confirmed save, keeps the typed input after a failure, and disables the button while saving to prevent duplicate entries. `App.jsx` tags each response with the request it answers, so a slow response for one patient can't appear under another.

## Known limitations

- **No authentication.** The brief excluded it, but anyone who knows a patient ID can read or add that patient's logs. In production, the patient would come from an authenticated session, never from the URL.
- **The daily average mixes symptoms.** A headache rated 8 and a cough rated 2 average to 5. The brief asks for one severity trend. A next step would be a symptom category field and a line per category.
- **No editing or deleting entries.**
- **An unknown patient returns `[]`, not 404.** There is no patients table to check against, so a new patient and a mistyped ID look the same.
- **SQLite.** It handles one writer at a time, which is fine here. A multi-user deployment would use Postgres with Alembic migrations, since the schema is currently created with `create_all`.
- **No pagination.** The history endpoint returns every entry. Pagination would be needed once a patient has thousands.

## AI usage

> **Fill this in before submitting.** It must describe what *you* did. Below is a factual record of what the AI did, so you can edit it into your own words.

**Tools:** Claude (Anthropic), in the Claude app and in Claude Code.

**What the AI did:**
- **Planning:** Claude produced the implementation plan from the brief: stack choice, data model, API shape, edge cases to test, build order and a video outline. It changed the plan after I shared the acceptance criteria, and again after I chose React.
- **Code:** Claude Code wrote the backend (`app/`), the tests (`tests/`, `frontend/src/**/*.test.*`), the React front end, the CSS, the CI workflow and this README. It made one commit per step.
- **Checking:** Claude Code ran both test suites and tested the app in a browser: the seeded history, an empty submission, a valid submission, and a submission with the server stopped. It found and fixed two issues that way: a validation message that stayed after the fields were fixed, and demo data seeded at odd local times.

**What I verified or changed:** *(write your own)*
- e.g. read through each file and can explain ...
- e.g. ran the app myself and tried ...
- e.g. changed ...
