import jwt
from fastapi import Request

from app.core.security import decode_access_token
from app.database import SessionLocal
from app.models.audit_log import AuditLog

# Not worth logging: health checks, docs, CORS preflight.
_SKIP_PREFIXES = ("/health", "/docs", "/openapi.json", "/redoc")
# Reads that are still logged because they expose patient data.
_AUDITED_READ_PREFIXES = ("/patients", "/prescriptions", "/medications", "/allergies", "/medication-events", "/reconciliation", "/audit", "/users", "/research")


def write_audit(action: str, *, user_id=None, role=None, path=None, status_code=None, ip=None) -> None:
    """Never lets an audit problem break the request."""
    db = SessionLocal()
    try:
        db.add(AuditLog(user_id=user_id, user_role=role, action=action, path=path, status_code=status_code, ip=ip))
        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()


async def audit_middleware(request: Request, call_next):
    response = await call_next(request)
    path, method = request.url.path, request.method
    if method == "OPTIONS" or path.startswith(_SKIP_PREFIXES):
        return response
    if method == "GET" and not path.startswith(_AUDITED_READ_PREFIXES):
        return response
    if path.startswith("/auth/"):  # login / register write their own, more precise entries
        return response

    user_id = role = None
    header = request.headers.get("authorization", "")
    if header.lower().startswith("bearer "):
        try:
            payload = decode_access_token(header[7:])
            user_id, role = int(payload["sub"]), payload.get("role")
        except (jwt.PyJWTError, KeyError, ValueError):
            pass
    write_audit(
        f"{method} {path}",
        user_id=user_id,
        role=role,
        path=path,
        status_code=response.status_code,
        ip=request.client.host if request.client else None,
    )
    return response