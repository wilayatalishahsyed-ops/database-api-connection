from fastapi import APIRouter

from .. import crud
from ..dependencies import SessionDep
from ..models import City

router = APIRouter(prefix="/cities", tags=["cities"])


@router.get("", response_model=list[City])
def list_cities(session: SessionDep) -> list[City]:
    return crud.list_cities(session)
