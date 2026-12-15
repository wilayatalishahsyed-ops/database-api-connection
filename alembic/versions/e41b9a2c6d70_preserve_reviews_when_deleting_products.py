"""preserve reviews when deleting products

Revision ID: e41b9a2c6d70
Revises: d13a8e52c0b1
Create Date: 2026-12-03

"""
from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op


revision: str = "e41b9a2c6d70"
down_revision: Union[str, Sequence[str], None] = "d13a8e52c0b1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "reviews",
        sa.Column("product_name_snapshot", sa.Text(), nullable=True),
    )
    op.execute(
        sa.text(
            """
            UPDATE reviews AS review
            SET product_name_snapshot = product.name
            FROM products AS product
            WHERE product.product_id = review.product_id
            """
        )
    )
    op.alter_column(
        "reviews",
        "product_name_snapshot",
        existing_type=sa.Text(),
        nullable=False,
    )

    product_foreign_keys = [
        foreign_key
        for foreign_key in sa.inspect(op.get_bind()).get_foreign_keys("reviews")
        if foreign_key["referred_table"] == "products"
        and "product_id" in foreign_key["constrained_columns"]
    ]
    if len(product_foreign_keys) != 1 or not product_foreign_keys[0]["name"]:
        raise RuntimeError(
            "Expected one named reviews.product_id foreign key to products."
        )
    op.drop_constraint(
        product_foreign_keys[0]["name"],
        "reviews",
        type_="foreignkey",
    )


def downgrade() -> None:
    bind = op.get_bind()
    orphaned_product_ids = bind.execute(
        sa.text(
            """
            SELECT count(*)
            FROM reviews AS review
            LEFT JOIN products AS product
              ON product.product_id = review.product_id
            WHERE product.product_id IS NULL
            """
        )
    ).scalar_one()
    if orphaned_product_ids:
        raise RuntimeError(
            "Cannot restore the product foreign key while reviews refer to "
            "deleted products."
        )

    op.create_foreign_key(
        "reviews_product_id_fkey",
        "reviews",
        "products",
        ["product_id"],
        ["product_id"],
    )
    op.drop_column("reviews", "product_name_snapshot")
