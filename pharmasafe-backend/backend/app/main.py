from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.database import Base, engine
from app.routers import allergies, medication_events, medications, patients, prescriptions

# --- Create tables on startup (MVP only) ---------------------------------
# For the MVP we create tables directly from the SQLAlchemy models.
# Once the schema stabilizes, switch to Alembic migrations
# (`alembic revision --autogenerate` + `alembic upgrade head`) so schema
# changes are tracked instead of just re-created.
import app.models  # noqa: F401  (ensures every model is registered on Base)

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="PharmaSafe API",
    description=(
        "Decision-support and medication-reconciliation API for pharmacists. "
        "This system does not prescribe, diagnose, or replace professional judgment — "
        "see project safety guidelines."
    ),
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(patients.router)
app.include_router(medications.router)
app.include_router(prescriptions.router)
app.include_router(medication_events.router)
app.include_router(allergies.router)


@app.get("/health", tags=["health"])
def health_check():
    return {"status": "ok", "environment": settings.environment}
