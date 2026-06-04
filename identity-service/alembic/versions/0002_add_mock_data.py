"""Add mock data

Revision ID: 0002
Revises: 0001
Create Date: 2026-05-16 02:35:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Insert mock national IDs
    op.execute("INSERT INTO users (national_id, is_registered, has_received_signature) VALUES ('ID-1001', false, false)")
    op.execute("INSERT INTO users (national_id, is_registered, has_received_signature) VALUES ('ID-1002', false, false)")
    op.execute("INSERT INTO users (national_id, is_registered, has_received_signature) VALUES ('ID-1003', false, false)")
    op.execute("INSERT INTO users (national_id, is_registered, has_received_signature) VALUES ('ID-1004', false, false)")
    op.execute("INSERT INTO users (national_id, is_registered, has_received_signature) VALUES ('ID-1005', false, false)")


def downgrade() -> None:
    op.execute("DELETE FROM users WHERE national_id IN ('ID-1001', 'ID-1002', 'ID-1003', 'ID-1004', 'ID-1005')")
