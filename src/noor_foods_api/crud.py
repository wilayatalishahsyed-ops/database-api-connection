from sqlalchemy import func, or_
from sqlmodel import Session, col, select

from .models import (
    Category,
    CategoryCreate,
    CategoryUpdate,
    City,
    Customer,
    CustomerOption,
    Order,
    OrderCreate,
    OrderItem,
    OrderRead,
    Product,
    ProductCreate,
    ProductUpdate,
    Supplier,
    SupplierCreate,
    SupplierUpdate,
)


def list_cities(session: Session) -> list[City]:
    statement = select(City).order_by(col(City.name))
    return list(session.exec(statement).all())


def list_categories(session: Session) -> list[Category]:
    statement = select(Category).order_by(col(Category.category_id))
    return list(session.exec(statement).all())


def list_suppliers(session: Session) -> list[Supplier]:
    statement = select(Supplier).order_by(col(Supplier.supplier_id))
    return list(session.exec(statement).all())


def get_city(session: Session, city_id: int) -> City | None:
    return session.get(City, city_id)


def get_supplier(session: Session, supplier_id: int) -> Supplier | None:
    return session.get(Supplier, supplier_id)


def create_supplier(session: Session, payload: SupplierCreate) -> Supplier:
    supplier = Supplier.model_validate(payload)
    session.add(supplier)
    session.commit()
    session.refresh(supplier)
    return supplier


def update_supplier(
    session: Session, supplier: Supplier, payload: SupplierUpdate
) -> Supplier:
    supplier.sqlmodel_update(payload.model_dump(exclude_unset=True))
    session.add(supplier)
    session.commit()
    session.refresh(supplier)
    return supplier


def count_supplier_products(session: Session, supplier_id: int) -> int:
    statement = (
        select(func.count())
        .select_from(Product)
        .where(Product.supplier_id == supplier_id)
    )
    return session.exec(statement).one()


def delete_supplier(session: Session, supplier: Supplier) -> None:
    session.delete(supplier)
    session.commit()


def search_customers(
    session: Session, *, search: str, limit: int = 10
) -> list[CustomerOption]:
    pattern = f"%{search.strip()}%"
    statement = (
        select(Customer.customer_id, Customer.full_name)
        .where(
            or_(
                col(Customer.full_name).ilike(pattern),
                col(Customer.email).ilike(pattern),
            )
        )
        .order_by(col(Customer.full_name), col(Customer.customer_id))
        .limit(limit)
    )
    return [
        CustomerOption(customer_id=row.customer_id, full_name=row.full_name)
        for row in session.exec(statement)
    ]


def create_category(session: Session, payload: CategoryCreate) -> Category:
    category = Category.model_validate(payload)
    session.add(category)
    session.commit()
    session.refresh(category)
    return category


def update_category(
    session: Session, category: Category, payload: CategoryUpdate
) -> Category:
    category.sqlmodel_update(payload.model_dump(exclude_unset=True))
    session.add(category)
    session.commit()
    session.refresh(category)
    return category


def delete_category(session: Session, category: Category) -> None:
    session.delete(category)
    session.commit()


def get_category(session: Session, category_id: int) -> Category | None:
    return session.get(Category, category_id)


def list_products(
    session: Session,
    *,
    category_id: int | None = None,
    search: str | None = None,
    in_stock: bool | None = None,
    limit: int = 20,
    offset: int = 0,
) -> list[Product]:
    statement = select(Product)

    if category_id is not None:
        statement = statement.where(Product.category_id == category_id)
    if search is not None:
        statement = statement.where(col(Product.name).ilike(f"%{search}%"))
    if in_stock is True:
        statement = statement.where(Product.stock_quantity > 0)
    if in_stock is False:
        statement = statement.where(Product.stock_quantity == 0)

    statement = (
        statement.order_by(col(Product.product_id)).offset(offset).limit(limit)
    )
    return list(session.exec(statement).all())


def count_products(
    session: Session,
    *,
    category_id: int | None = None,
    search: str | None = None,
    in_stock: bool | None = None,
) -> int:
    statement = select(func.count()).select_from(Product)
    if category_id is not None:
        statement = statement.where(Product.category_id == category_id)
    if search is not None:
        statement = statement.where(col(Product.name).ilike(f"%{search}%"))
    if in_stock is True:
        statement = statement.where(Product.stock_quantity > 0)
    if in_stock is False:
        statement = statement.where(Product.stock_quantity == 0)
    return session.exec(statement).one()


def get_product(session: Session, product_id: int) -> Product | None:
    return session.get(Product, product_id)


def get_products_by_ids(
    session: Session, product_ids: set[int]
) -> list[Product]:
    if not product_ids:
        return []
    statement = select(Product).where(col(Product.product_id).in_(product_ids))
    return list(session.exec(statement).all())


def create_product(session: Session, payload: ProductCreate) -> Product:
    product = Product.model_validate(payload)
    session.add(product)
    session.commit()
    session.refresh(product)
    return product


def update_product(
    session: Session, product: Product, payload: ProductUpdate
) -> Product:
    product.sqlmodel_update(payload.model_dump(exclude_unset=True))
    session.add(product)
    session.commit()
    session.refresh(product)
    return product


def delete_product(session: Session, product: Product) -> None:
    session.delete(product)
    session.commit()


def list_orders(
    session: Session,
    *,
    limit: int = 100,
    offset: int = 0,
    order_id: int | None = None,
) -> list[OrderRead]:
    page_statement = (
        select(
            Order.order_id,
            Customer.full_name.label("customer_name"),
            Order.ordered_at,
            Order.status,
            Order.delivery_fee,
        )
        .join(Customer, Customer.customer_id == Order.customer_id)
    )
    if order_id is not None:
        page_statement = page_statement.where(Order.order_id == order_id)
    page = (
        page_statement.order_by(
            col(Order.ordered_at).desc(), col(Order.order_id).desc()
        )
        .offset(offset)
        .limit(limit)
        .subquery()
    )
    items_total = (
        select(
            OrderItem.order_id.label("order_id"),
            func.sum(OrderItem.quantity * OrderItem.unit_price).label(
                "items_total"
            ),
        )
        .join(page, page.c.order_id == OrderItem.order_id)
        .group_by(OrderItem.order_id)
        .subquery()
    )
    statement = (
        select(
            page.c.order_id,
            page.c.customer_name,
            page.c.ordered_at,
            page.c.status,
            (
                func.coalesce(items_total.c.items_total, 0)
                + page.c.delivery_fee
            ).label("total"),
        )
        .outerjoin(items_total, items_total.c.order_id == page.c.order_id)
        .order_by(col(page.c.ordered_at).desc(), col(page.c.order_id).desc())
    )
    return [
        OrderRead(
            order_id=row.order_id,
            customer_name=row.customer_name,
            ordered_at=row.ordered_at,
            status=row.status,
            total=row.total,
        )
        for row in session.exec(statement)
    ]


def get_order_read(session: Session, order_id: int) -> OrderRead | None:
    orders = list_orders(session, limit=1, order_id=order_id)
    return orders[0] if orders else None


def create_order(
    session: Session,
    payload: OrderCreate,
    products_by_id: dict[int, Product],
) -> Order:
    order = Order(
        customer_id=payload.customer_id,
        delivery_fee=payload.delivery_fee,
    )
    session.add(order)
    session.flush()
    if order.order_id is None:
        raise RuntimeError("The database did not assign an order ID.")

    session.add_all(
        [
            OrderItem(
                order_id=order.order_id,
                product_id=item.product_id,
                product_name_snapshot=products_by_id[item.product_id].name,
                quantity=item.quantity,
                unit_price=products_by_id[item.product_id].unit_price,
            )
            for item in payload.items
        ]
    )
    session.commit()
    session.refresh(order)
    return order


def delete_order(session: Session, order: Order) -> None:
    session.delete(order)
    session.commit()


def get_dashboard_stats(session: Session) -> dict[str, int]:
    product_count = session.exec(
        select(func.count()).select_from(Product)
    ).one()
    category_count = session.exec(
        select(func.count()).select_from(Category)
    ).one()
    order_count = session.exec(select(func.count()).select_from(Order)).one()
    pending_count = session.exec(
        select(func.count())
        .select_from(Order)
        .where(func.lower(Order.status) == "pending")
    ).one()
    delivered_count = session.exec(
        select(func.count())
        .select_from(Order)
        .where(func.lower(Order.status) == "delivered")
    ).one()
    return {
        "products": product_count,
        "categories": category_count,
        "orders": order_count,
        "pending_orders": pending_count,
        "delivered_orders": delivered_count,
    }
