from typing import Annotated

from fastapi import APIRouter, Query

from .. import crud
from ..dependencies import SessionDep
from ..models import CustomerOption

router = APIRouter(prefix="/customers", tags=["customers"])


@router.get("", response_model=list[CustomerOption])
def search_customers(
    session: SessionDep,
    search: Annotated[str, Query(min_length=2, max_length=100)],
    limit: Annotated[int, Query(ge=1, le=20)] = 10,
) -> list[CustomerOption]:
    return crud.search_customers(session, search=search, limit=limit)
