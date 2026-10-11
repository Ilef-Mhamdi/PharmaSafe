# PharmaSafe — Backend (Phase 1 MVP)

FastAPI + PostgreSQL backend covering the MVP entities: patients, medications,
prescriptions (+ items), medication events (timeline), and allergies.

No AI components yet — this is the deterministic data layer the rest of the
system builds on. Every important record carries `source` / `confidence` /
timestamp fields so later AI-extracted data stays distinguishable from
manually entered data (see cahier des charges §7 — explicabilité).

## Setup

1. **Start Postgres** (requires Docker):
   ```bash
   docker compose up -d
   ```

2. **Create a virtual environment and install dependencies:**
   ```bash
   python -m venv venv
   source venv/bin/activate   # Windows: venv\Scripts\activate
   pip install -r requirements.txt
   ```

3. **Configure environment variables:**
   ```bash
   cp .env.example .env
   # edit .env if your local Postgres isn't on the default port/credentials
   ```

4. **Run the API:**
   ```bash
   uvicorn app.main:app --reload
   ```

5. Open the interactive API docs at http://localhost:8000/docs

Tables are created automatically on startup for now (`Base.metadata.create_all`).
Once the schema stabilizes, switch to Alembic migrations instead.

## Project layout

```
app/
  core/config.py      settings (reads .env)
  database.py          engine, session, declarative Base
  models/              SQLAlchemy ORM models (one file per entity)
  schemas/              Pydantic request/response schemas
  routers/              FastAPI route handlers (CRUD per entity)
  main.py               app creation, CORS, router wiring
```

## Endpoints implemented so far

- `GET/POST/PATCH/DELETE /patients`
- `GET/POST/PATCH/DELETE /medications` (with `?q=` name search)
- `GET/POST/PATCH/DELETE /prescriptions`, plus nested
  `POST /prescriptions/{id}/items`, `PATCH/DELETE /prescriptions/items/{id}`
- `GET/POST/DELETE /medication-events` (filter with `?patient_id=`)
- `GET/POST/DELETE /allergies` (filter with `?patient_id=`)

## Not yet built (next parts)

- Authentication & role-based access (pharmacist / researcher / administrator)
- Alembic migrations
- Data ingestion from RxNorm / DailyMed / Synthea
- Reconciliation engine, image recognition, OCR, knowledge graph, RAG assistant
