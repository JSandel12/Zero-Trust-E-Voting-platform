"""Add idempotency fields

Revision ID: 0003
Revises: 0002
Create Date: 2026-05-22 22:45:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '0003'
down_revision = '0002'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('users', sa.Column('blinded_token', sa.String(), nullable=True))
    op.add_column('users', sa.Column('signature_issued', sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column('users', 'signature_issued')
    op.drop_column('users', 'blinded_token')
