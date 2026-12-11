from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.audit import write_audit
from fastapi.security import HTTPAuthorizationCredentials
from app.core.deps import bearer_scheme, get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.database import get_db
from app.models.user import User
from app.schemas.user import TokenResponse, UserCreate, UserLogin, UserRead

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: UserCreate,
    request: Request,
    db: Session = Depends(get_db),
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
):
    email = payload.email.lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    # Only the very first account (empty database) may self-register: it becomes the administrator (bootstrap).
    # After that, accounts are created by an administrator only; the role is never chosen by the caller here.
    is_first_user = db.query(User).count() == 0
    if not is_first_user:
        caller = get_current_user(credentials, db)  # 401 if not logged in
        if caller.role != "administrator":
            raise HTTPException(status_code=403, detail="Only an administrator can create accounts.")
        
    user = User(
        full_name=payload.full_name.strip(),
        email=email,
        hashed_password=hash_password(payload.password),
        role="administrator" if is_first_user else "pharmacist",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    write_audit("register", user_id=user.id, role=user.role, path="/auth/register", status_code=201, ip=request.client.host if request.client else None)
    return TokenResponse(access_token=create_access_token(user.id, user.role), user=user)


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLogin, request: Request, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    # Same message for "unknown email" and "wrong password" on purpose.
    ip = request.client.host if request.client else None
    if user is None or not user.is_active or not verify_password(payload.password, user.hashed_password):
        write_audit("login_failed", user_id=user.id if user else None, path="/auth/login", status_code=401, ip=ip)
        raise HTTPException(status_code=401, detail="Incorrect email or password.")
    write_audit("login", user_id=user.id, role=user.role, path="/auth/login", status_code=200, ip=ip)
    return TokenResponse(access_token=create_access_token(user.id, user.role), user=user)


@router.get("/me", response_model=UserRead)
def me(current_user: User = Depends(get_current_user)):
    return current_user