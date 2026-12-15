
import logging
import time
from collections.abc import Awaitable, Callable
from pathlib import Path

from fastapi import FastAPI, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import IntegrityError, OperationalError

from . import crud
from .config import configure_logging, get_settings
from .dependencies import SessionDep
from .routers import categories, cities, customers, orders, products, suppliers

configure_logging(debug=get_settings().debug)
logger = logging.getLogger(__name__)
frontend_dir = Path(__file__).resolve().parents[2] / "frontend"

app = FastAPI(
    title="Noor Foods API",
    description="Products, orders and stock for Noor Foods.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type"],
)

app.include_router(categories.router)
app.include_router(cities.router)
app.include_router(customers.router)
app.include_router(orders.router)
app.include_router(products.router)
app.include_router(suppliers.router)


@app.middleware("http")
async def log_requests(
    request: Request, call_next: Callable[[Request, Awaitable[Response]]]
) -> Response:
    start_time = time.perf_counter()
    response = await call_next(request)
    process_time = (time.perf_counter() - start_time) * 1000

    logger.info(
        "%s %s completed in %.2fms with status code %s",
        request.method,
        request.url.path,
        process_time,
        response.status_code,
    )
    return response


@app.exception_handler(IntegrityError)
def handle_integrity_error(
    request: Request, exc: IntegrityError
) -> JSONResponse:
    logger.warning("Integrity error on %s: %s", request.url.path, exc.orig)
    return JSONResponse(
        status_code=status.HTTP_409_CONFLICT,
        content={
            "detail": "This conflicts with existing data, such as a "
            "duplicate value or a row that is still in use."
        },
    )


@app.exception_handler(OperationalError)
def handle_database_unavailable(
    request: Request, exc: OperationalError
) -> JSONResponse:
    logger.error(
        "Database operation failed on %s: %s", request.url.path, exc.orig
    )
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={
            "detail": (
                "The database is unavailable. Check DATABASE_URL, confirm "
                "PostgreSQL is running, and verify the database credentials."
            )
        },
    )


@app.get("/")
def read_root() -> FileResponse:
    return FileResponse(frontend_dir / "index.html")


@app.get("/dashboard/stats")
def dashboard_stats(session: SessionDep) -> dict[str, int]:
    return crud.get_dashboard_stats(session)


app.mount(
    "/",
    StaticFiles(directory=frontend_dir, html=True),
    name="frontend",
)
