"""fix pill embedding dimension to 384 (DINOv2-small)

Revision ID: b5d2e8a1c3f7
Revises: f77a4ba48127
"""
from alembic import op

revision = "b5d2e8a1c3f7"
down_revision = "f77a4ba48127"
branch_labels = None
depends_on = None

TABLE = "pill_reference_images"


def upgrade() -> None:
    # Safe while the table is empty or holds only 384-d vectors.
    op.execute(f"ALTER TABLE {TABLE} ALTER COLUMN embedding TYPE vector(384)")


def downgrade() -> None:
    op.execute(f"ALTER TABLE {TABLE} ALTER COLUMN embedding TYPE vector")