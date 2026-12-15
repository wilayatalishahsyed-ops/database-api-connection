"""index orders for newest-first dashboard listing

Revision ID: 4a2d6c9e8f31
Revises: 7c4c0ea1d213
Create Date: 2026-12-02

"""
from typing import Sequence, Union

from alembic import op

revision: str = "4a2d6c9e8f31"
down_revision: Union[str, Sequence[str], None] = "7c4c0ea1d213"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index(
        "ix_orders_ordered_at_order_id",
        "orders",
        ["ordered_at", "order_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_orders_ordered_at_order_id", table_name="orders")
