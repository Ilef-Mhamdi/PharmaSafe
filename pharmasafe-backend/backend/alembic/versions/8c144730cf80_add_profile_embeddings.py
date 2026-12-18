"""add profile embeddings

Revision ID: 8c144730cf80
Revises: 64042fbb03d8
Create Date: 2026-12-18 12:21:29.516747

Phase D (similar cases, cahier 6.8). Creates the pgvector extension and two tables.
The downgrade drops only the two tables. It never drops the extension, because other
objects could depend on it.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from pgvector.sqlalchemy import Vector


# revision identifiers, used by Alembic.
revision: str = '8c144730cf80'
down_revision: Union[str, None] = '64042fbb03d8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    op.create_table('patient_profile_embeddings',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('patient_id', sa.Integer(), nullable=False),
    sa.Column('variant', sa.String(length=32), nullable=False),
    sa.Column('vocabulary_version', sa.Integer(), nullable=False),
    sa.Column('embedding', Vector(), nullable=False),
    sa.Column('n_items', sa.Integer(), nullable=False),
    sa.Column('computed_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('source', sa.String(length=64), nullable=False),
    sa.Column('confidence', sa.Float(), nullable=True),
    sa.ForeignKeyConstraint(['patient_id'], ['patients.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('patient_id', 'variant', 'vocabulary_version', name='uq_profile_embedding_patient_variant_version')
    )
    op.create_index(op.f('ix_patient_profile_embeddings_id'), 'patient_profile_embeddings', ['id'], unique=False)
    op.create_index(op.f('ix_patient_profile_embeddings_patient_id'), 'patient_profile_embeddings', ['patient_id'], unique=False)
    op.create_index(op.f('ix_patient_profile_embeddings_variant'), 'patient_profile_embeddings', ['variant'], unique=False)
    op.create_index(op.f('ix_patient_profile_embeddings_vocabulary_version'), 'patient_profile_embeddings', ['vocabulary_version'], unique=False)
    op.create_table('profile_vocabulary',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('version', sa.Integer(), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.Column('kind', sa.String(length=12), nullable=False),
    sa.Column('drug_id', sa.Integer(), nullable=True),
    sa.Column('drug_class_id', sa.Integer(), nullable=True),
    sa.Column('label', sa.String(length=255), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.CheckConstraint("(kind = 'ingredient' AND drug_id IS NOT NULL AND drug_class_id IS NULL) OR (kind = 'class' AND drug_class_id IS NOT NULL AND drug_id IS NULL)", name='ck_profile_vocab_kind_matches_reference'),
    sa.ForeignKeyConstraint(['drug_class_id'], ['drug_classes.id'], ),
    sa.ForeignKeyConstraint(['drug_id'], ['drugs.id'], ),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('version', 'position', name='uq_profile_vocab_version_position')
    )
    op.create_index(op.f('ix_profile_vocabulary_id'), 'profile_vocabulary', ['id'], unique=False)
    op.create_index(op.f('ix_profile_vocabulary_version'), 'profile_vocabulary', ['version'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_profile_vocabulary_version'), table_name='profile_vocabulary')
    op.drop_index(op.f('ix_profile_vocabulary_id'), table_name='profile_vocabulary')
    op.drop_table('profile_vocabulary')
    op.drop_index(op.f('ix_patient_profile_embeddings_vocabulary_version'), table_name='patient_profile_embeddings')
    op.drop_index(op.f('ix_patient_profile_embeddings_variant'), table_name='patient_profile_embeddings')
    op.drop_index(op.f('ix_patient_profile_embeddings_patient_id'), table_name='patient_profile_embeddings')
    op.drop_index(op.f('ix_patient_profile_embeddings_id'), table_name='patient_profile_embeddings')
    op.drop_table('patient_profile_embeddings')