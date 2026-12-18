"""
Test setup. Runs BEFORE any test file is imported.

- Uses a throwaway PostgreSQL database named `pharmasafe_test` on the same server as the real one.
  The real database is never opened by the tests.
- Replaces RxNav (network) with a small fake dictionary. Test codes (T-...) are fixtures, not real RxNorm codes.
"""
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app.core.config import settings

TEST_DB_NAME = "pharmasafe_test"

# Point the app at the throwaway database BEFORE app.database creates its engine.
_server_url = make_url(settings.database_url)
settings.database_url = _server_url.set(database=TEST_DB_NAME).render_as_string(hide_password=False)

from app.database import Base, SessionLocal, engine  # noqa: E402
import app.models  # noqa: E402,F401  (registers all tables)
from app.services import rxnav  # noqa: E402


def _admin_engine():
    # Connects to the server's maintenance database "postgres" to create/drop the test database.
    return create_engine(_server_url.set(database="postgres"), isolation_level="AUTOCOMMIT")


@pytest.fixture(scope="session", autouse=True)
def _throwaway_database():
    assert engine.url.database == TEST_DB_NAME, "Refusing to run: not the throwaway test database"
    admin = _admin_engine()
    with admin.connect() as conn:
        conn.execute(text(f'DROP DATABASE IF EXISTS "{TEST_DB_NAME}" WITH (FORCE)'))
        conn.execute(text(f'CREATE DATABASE "{TEST_DB_NAME}"'))
    # NEW: the similar-cases tables (Phase D) have a vector column, so the extension must exist first.
    # This runs only inside the throwaway test database, never in the real one.
    ext_engine = create_engine(_server_url.set(database=TEST_DB_NAME), isolation_level="AUTOCOMMIT")
    with ext_engine.connect() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
    ext_engine.dispose()
    Base.metadata.create_all(engine)
    yield
    engine.dispose()
    with admin.connect() as conn:
        conn.execute(text(f'DROP DATABASE IF EXISTS "{TEST_DB_NAME}" WITH (FORCE)'))
    admin.dispose()


@pytest.fixture
def db():
    assert engine.url.database == TEST_DB_NAME, "Refusing to run: not the throwaway test database"
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
        names = ", ".join(f'"{t.name}"' for t in Base.metadata.sorted_tables)
        with engine.begin() as conn:
            conn.execute(text(f"TRUNCATE {names} RESTART IDENTITY CASCADE"))


# --- fake RxNav ---------------------------------------------------------------------------------
# term (lowercase) -> (rxcui, ingredient name, match_type)
FAKE_RXNAV = {
    "acetaminophen": ("T-ACET", "acetaminophen", "exact"),
    "oxycodone": ("T-OXY", "oxycodone", "exact"),
    "oxycodone hydrochloride": ("T-OXY", "oxycodone", "exact"),
    "warfarin": ("T-WARF", "warfarin", "exact"),
    "aspirin": ("T-ASA", "aspirin", "exact"),
    "ibuprofen": ("T-IBU", "ibuprofen", "exact"),
    "amoxicillin": ("T-AMOX", "amoxicillin", "exact"),
    "amoxicilin": ("T-AMOX", "amoxicillin", "approximate"),  # typo -> approximate match
    "penicillin v": ("T-PENV", "penicillin v", "exact"),
    "medroxyprogesterone acetate": ("T-MPA", "medroxyprogesterone", "exact"),
    "metformin": ("T-MET", "metformin", "exact"),
}


@pytest.fixture(autouse=True)
def _fake_rxnav(monkeypatch):
    def fake_find_rxcui(term):
        hit = FAKE_RXNAV.get(term)
        return (hit[0], hit[2]) if hit else (None, "none")

    def fake_resolve_to_ingredients(rxcui):
        for code, name, _ in FAKE_RXNAV.values():
            if code == rxcui:
                return [rxnav.Concept(rxcui=code, name=name, tty="IN")]
        return []

    def no_network(*args, **kwargs):
        raise AssertionError("A test tried to call the real RxNav. Add the term to FAKE_RXNAV instead.")

    monkeypatch.setattr(rxnav, "find_rxcui", fake_find_rxcui)
    monkeypatch.setattr(rxnav, "resolve_to_ingredients", fake_resolve_to_ingredients)
    monkeypatch.setattr(rxnav, "_get", no_network)