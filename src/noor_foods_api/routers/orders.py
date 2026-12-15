from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status

from .. import crud
from ..dependencies import SessionDep
from ..models import (
    Customer,
    Order,
    OrderCreate,
    OrderRead,
    OrderStatusUpdate,
    utc_now,
)

router = APIRouter(prefix="/orders", tags=["orders"])


@router.get("", response_model=list[OrderRead])
def list_orders(
    session: SessionDep,
    limit: Annotated[int, Query(ge=1, le=100)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[OrderRead]:
    return crud.list_orders(session, limit=limit, offset=offset)


@router.get("/{order_id}", response_model=OrderRead)
def get_order(order_id: int, session: SessionDep) -> OrderRead:
    order = crud.get_order_read(session, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


@router.post("", response_model=OrderRead, status_code=status.HTTP_201_CREATED)
def create_order(payload: OrderCreate, session: SessionDep) -> OrderRead:
    if session.get(Customer, payload.customer_id) is None:
        raise HTTPException(status_code=404, detail="Customer not found")

    product_ids = {item.product_id for item in payload.items}
    products = crud.get_products_by_ids(session, product_ids)
    products_by_id = {
        product.product_id: product
        for product in products
        if product.product_id is not None
    }
    missing_product_ids = product_ids - products_by_id.keys()
    if missing_product_ids:
        missing_ids = ", ".join(str(product_id) for product_id in sorted(missing_product_ids))
        raise HTTPException(
            status_code=404,
            detail=f"Product not found: {missing_ids}",
        )

    order = crud.create_order(session, payload, products_by_id)
    if order.order_id is None:
        raise RuntimeError("The database did not assign an order ID.")
    created_order = crud.get_order_read(session, order.order_id)
    if created_order is None:
        raise RuntimeError("The created order could not be loaded.")
    return created_order


@router.patch("/{order_id}", response_model=OrderRead)
def update_order_status(
    order_id: int, payload: OrderStatusUpdate, session: SessionDep
) -> OrderRead:
    order = session.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    order.status = payload.status
    if payload.status == "delivered":
        if order.delivered_at is None:
            order.delivered_at = max(
                utc_now(), order.ordered_at + timedelta(microseconds=1)
            )
    else:
        order.delivered_at = None
    session.add(order)
    session.commit()
    session.refresh(order)

    updated_order = crud.get_order_read(session, order_id)
    if updated_order is None:
        raise RuntimeError("The updated order could not be loaded.")
    return updated_order


@router.delete("/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_order(order_id: int, session: SessionDep) -> Response:
    order = session.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    crud.delete_order(session, order)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
