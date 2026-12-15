"""preserve order items when deleting products

Revision ID: d13a8e52c0b1
Revises: 10fc25e32f5c
Create Date: 2026-12-03

"""
from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op


revision: str = "d13a8e52c0b1"
down_revision: Union[str, Sequence[str], None] = "10fc25e32f5c"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "order_items",
        sa.Column("product_name_snapshot", sa.Text(), nullable=True),
    )
    op.execute(
        sa.text(
            """
            UPDATE order_items AS order_item
            SET product_name_snapshot = product.name
            FROM products AS product
            WHERE product.product_id = order_item.product_id
            """
        )
    )
    op.alter_column(
        "order_items",
        "product_name_snapshot",
        existing_type=sa.Text(),
        nullable=False,
    )

    product_foreign_keys = [
        foreign_key
        for foreign_key in sa.inspect(op.get_bind()).get_foreign_keys("order_items")
        if foreign_key["referred_table"] == "products"
        and "product_id" in foreign_key["constrained_columns"]
    ]
    if len(product_foreign_keys) != 1 or not product_foreign_keys[0]["name"]:
        raise RuntimeError(
            "Expected one named order_items.product_id foreign key to products."
        )
    op.drop_constraint(
        product_foreign_keys[0]["name"],
        "order_items",
        type_="foreignkey",
    )


def downgrade() -> None:
    bind = op.get_bind()
    orphaned_product_ids = bind.execute(
        sa.text(
            """
            SELECT count(*)
            FROM order_items AS order_item
            LEFT JOIN products AS product
              ON product.product_id = order_item.product_id
            WHERE product.product_id IS NULL
            """
        )
    ).scalar_one()
    if orphaned_product_ids:
        raise RuntimeError(
            "Cannot restore the product foreign key while historical order "
            "items refer to deleted products."
        )

    op.create_foreign_key(
        "order_items_product_id_fkey",
        "order_items",
        "products",
        ["product_id"],
        ["product_id"],
    )
    op.drop_column("order_items", "product_name_snapshot")
