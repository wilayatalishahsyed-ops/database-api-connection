from fastapi import APIRouter, HTTPException, Response, status

from .. import crud
from ..dependencies import SessionDep
from ..models import Supplier, SupplierCreate, SupplierUpdate

router = APIRouter(prefix="/suppliers", tags=["suppliers"])


@router.get("", response_model=list[Supplier])
def list_suppliers(session: SessionDep) -> list[Supplier]:
    return crud.list_suppliers(session)


@router.post("", response_model=Supplier, status_code=status.HTTP_201_CREATED)
def create_supplier(payload: SupplierCreate, session: SessionDep) -> Supplier:
    if crud.get_city(session, payload.city_id) is None:
        raise HTTPException(status_code=404, detail="City not found")
    return crud.create_supplier(session, payload)


@router.patch("/{supplier_id}", response_model=Supplier)
def update_supplier(
    supplier_id: int, payload: SupplierUpdate, session: SessionDep
) -> Supplier:
    supplier = crud.get_supplier(session, supplier_id)
    if supplier is None:
        raise HTTPException(status_code=404, detail="Supplier not found")
    if payload.city_id is not None and crud.get_city(session, payload.city_id) is None:
        raise HTTPException(status_code=404, detail="City not found")
    return crud.update_supplier(session, supplier, payload)


@router.delete("/{supplier_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_supplier(supplier_id: int, session: SessionDep) -> Response:
    supplier = crud.get_supplier(session, supplier_id)
    if supplier is None:
        raise HTTPException(status_code=404, detail="Supplier not found")
    if crud.count_supplier_products(session, supplier_id):
        raise HTTPException(
            status_code=409,
            detail="Supplier is assigned to one or more products and cannot be deleted.",
        )
    crud.delete_supplier(session, supplier)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
