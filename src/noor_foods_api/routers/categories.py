
from fastapi import APIRouter, HTTPException, Response, status

from .. import crud
from ..dependencies import SessionDep
from ..models import Category, CategoryCreate, CategoryUpdate

router = APIRouter(prefix="/categories", tags=["categories"])


@router.get("")
def list_categories(session: SessionDep) -> list[Category]:
    return crud.list_categories(session)


@router.post("", response_model=Category, status_code=status.HTTP_201_CREATED)
def create_category(payload: CategoryCreate, session: SessionDep) -> Category:
    return crud.create_category(session, payload)


@router.patch("/{category_id}", response_model=Category)
def update_category(
    category_id: int, payload: CategoryUpdate, session: SessionDep
) -> Category:
    category = crud.get_category(session, category_id)
    if category is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found",
        )
    return crud.update_category(session, category, payload)


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(category_id: int, session: SessionDep) -> Response:
    category = crud.get_category(session, category_id)
    if category is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found",
        )
    crud.delete_category(session, category)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
