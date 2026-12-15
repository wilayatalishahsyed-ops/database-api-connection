from collections.abc import Generator
from functools import lru_cache

from sqlalchemy import Engine
from sqlmodel import Session, create_engine

from .config import get_settings


@lru_cache
def get_engine() -> Engine:
    database_url = get_settings().database_url
    connect_args = (
        {"connect_timeout": 5}
        if database_url.startswith(("postgresql://", "postgresql+psycopg://"))
        else {}
    )
    return create_engine(database_url, connect_args=connect_args)


def get_session() -> Generator[Session]:
    with Session(get_engine()) as session:
        yield session
