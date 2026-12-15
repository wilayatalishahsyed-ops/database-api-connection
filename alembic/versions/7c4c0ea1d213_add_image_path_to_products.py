"""add image_path to products

Revision ID: 7c4c0ea1d213
Revises: 240515fef080
Create Date: 2026-12-02

"""
from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = "7c4c0ea1d213"
down_revision: Union[str, Sequence[str], None] = "240515fef080"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "products",
        sa.Column("image_path", sa.String(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("products", "image_path")
