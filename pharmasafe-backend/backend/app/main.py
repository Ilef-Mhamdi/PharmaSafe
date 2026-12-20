from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.audit import audit_middleware
from app.core.deps import get_current_user, no_writes_for_researchers, require_roles
from app.routers import allergies, auth, audit, brands, drugs, extraction, medication_events, medications, patients, prescriptions, reconciliation, safety, users, research
from app.routers import alerts
from app.routers import drug_labels
from app.routers import graph  # NEW
from app.routers import adverse_events
from app.routers import similar_cases
from app.routers import pill_recognition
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

app.middleware("http")(audit_middleware)

# Every route below requires a valid login token. Researchers are read-only. Administrator-only routers are listed separately.
protected = [Depends(no_writes_for_researchers)]
# Patient-level data (identifiable records): researchers get no access at all, only pharmacists and administrators.
patient_data = [Depends(require_roles("administrator", "pharmacist"))]
research_access = [Depends(require_roles("researcher", "administrator"))]
admin_only = [Depends(require_roles("administrator"))]
# Knowledge graph: reference data about drugs, no patient data, so every role may read it.
graph_access = [Depends(require_roles("administrator", "pharmacist", "researcher"))]  # NEW

app.include_router(auth.router)
app.include_router(patients.router, dependencies=patient_data)
app.include_router(medications.router, dependencies=protected)
app.include_router(prescriptions.router, dependencies=patient_data)
app.include_router(medication_events.router, dependencies=patient_data)
app.include_router(allergies.router, dependencies=patient_data)
app.include_router(drugs.router, dependencies=protected)
app.include_router(drug_labels.router, dependencies=protected)
app.include_router(brands.router, dependencies=protected)
app.include_router(extraction.router, dependencies=patient_data)
app.include_router(reconciliation.router, dependencies=patient_data)
app.include_router(safety.router, dependencies=patient_data)
app.include_router(alerts.router, dependencies=patient_data)
app.include_router(users.router, dependencies=admin_only)
app.include_router(audit.router, dependencies=admin_only)
app.include_router(research.router, dependencies=research_access)
app.include_router(graph.router, dependencies=graph_access)  # NEW
app.include_router(adverse_events.router, dependencies=protected)
app.include_router(adverse_events.patient_router, dependencies=patient_data)
app.include_router(similar_cases.router, dependencies=patient_data)
# Pill photos: pharmacists and administrators (same roles as patient data); researchers see only the evaluation.
app.include_router(pill_recognition.router, dependencies=patient_data)

@app.get("/health", tags=["health"])
def health_check():
    return {"status": "ok", "environment": settings.environment}