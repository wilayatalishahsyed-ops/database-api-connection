
from pathlib import Path, PurePosixPath, PureWindowsPath
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Query, Response, status
from fastapi.responses import FileResponse

from .. import crud
from ..dependencies import ProductDep, SessionDep
from ..models import ProductCreate, ProductRead, ProductUpdate

router = APIRouter(prefix="/products", tags=["products"])
IMAGE_DIRECTORY = (
    Path(__file__).resolve().parents[3] / "frontend" / "static" / "images"
)
IMAGE_EXTENSIONS = {".avif", ".gif", ".jpeg", ".jpg", ".png", ".webp"}


@router.get("", response_model=list[ProductRead])
def list_products(
    session: SessionDep,
    category_id: int | None = None,
    search: str | None = None,
    in_stock: bool | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> Any:
    return crud.list_products(
        session,
        category_id=category_id,
        search=search,
        in_stock=in_stock,
        limit=limit,
        offset=offset,
    )


@router.get("/count")
def count_products(
    session: SessionDep,
    category_id: int | None = None,
    search: str | None = None,
    in_stock: bool | None = None,
) -> dict[str, int]:
    return {
        "count": crud.count_products(
            session,
            category_id=category_id,
            search=search,
            in_stock=in_stock,
        )
    }


@router.get("/{product_id}", response_model=ProductRead)
def get_product(product: ProductDep) -> Any:
    return product


@router.get("/{product_id}/image", response_class=FileResponse)
def get_product_image(product: ProductDep) -> FileResponse:
    if not product.image_path:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="This product does not have an image.",
        )

    image_path = product.image_path.replace("\\", "/")
    relative_path = PurePosixPath(image_path)
    if (
        relative_path.is_absolute()
        or PureWindowsPath(image_path).is_absolute()
        or PureWindowsPath(image_path).drive
        or any(part in {".", ".."} for part in relative_path.parts)
        or "://" in image_path
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product image not found.",
        )

    image_name = relative_path.name
    if Path(image_name).suffix.lower() not in IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product image not found.",
        )

    image_root = IMAGE_DIRECTORY.resolve()
    image_file = (image_root / image_name).resolve()
    if (
        not image_file.is_relative_to(image_root)
        or not image_file.is_file()
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product image file is missing.",
        )

    return FileResponse(image_file)


@router.post(
    "", response_model=ProductRead, status_code=status.HTTP_201_CREATED
)
def create_product(payload: ProductCreate, session: SessionDep) -> Any:
    return crud.create_product(session, payload)


@router.patch("/{product_id}", response_model=ProductRead)
def update_product(
    product: ProductDep, payload: ProductUpdate, session: SessionDep
) -> Any:
    return crud.update_product(session, product, payload)


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_product(product: ProductDep, session: SessionDep) -> Response:
    crud.delete_product(session, product)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
