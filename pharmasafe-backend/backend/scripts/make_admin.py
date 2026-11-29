"""
Promotes (or changes the role of) an existing account. Run it on the server/your machine only: it is NOT an API route.

    python -m scripts.make_admin you@example.com            # -> administrator
    python -m scripts.make_admin you@example.com pharmacist # -> any of: administrator | pharmacist | researcher
"""
import sys

from app.database import SessionLocal
import app.models  # noqa: F401
from app.models.user import User

ROLES = {"administrator", "pharmacist", "researcher"}


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python -m scripts.make_admin EMAIL [role]")
        return
    email = sys.argv[1].strip().lower()
    role = sys.argv[2] if len(sys.argv) > 2 else "administrator"
    if role not in ROLES:
        print(f"Role must be one of {sorted(ROLES)}")
        return
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email).first()
        if user is None:
            print(f"No account with email {email}. Existing accounts:")
            for u in db.query(User).order_by(User.id).all():
                print(f"  {u.id}  {u.email}  {u.role}")
            return
        user.role = role
        db.commit()
        print(f"{user.email} is now '{role}'. Log out and log in again so the new role is in your token.")
    finally:
        db.close()


if __name__ == "__main__":
    main()