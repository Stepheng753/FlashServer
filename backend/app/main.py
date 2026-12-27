"""FlashServer API. Every route lives under /api."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException

from . import auth, openapi, startup
from .responses import reply
from .routers import auth as auth_router
from .routers import finance, invoices, monitor, todo, tutoring

logger = logging.getLogger("flashserver")


@asynccontextmanager
async def lifespan(app: FastAPI):
    startup.start()
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="Flash Server API", version="2.0.0", lifespan=lifespan, redirect_slashes=False,
        docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None, swagger_ui_oauth2_redirect_url=None,
    )

    @app.middleware("http")
    async def require_auth(request: Request, call_next):
        denied = await run_in_threadpool(auth.guard, request)
        return denied or await call_next(request)

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException):
        return reply({"error": exc.detail}, exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        return reply({"error": "Invalid request."}, 400)

    @app.exception_handler(Exception)
    async def server_error(request: Request, exc: Exception):
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return reply({"error": "Internal server error."}, 500)

    @app.get("/api/health", tags=["Health"])
    def health():
        """Public liveness check (no auth, no data)."""
        return {"status": "ok"}

    for module in (auth_router, todo, invoices, finance, tutoring, monitor):
        app.include_router(module.router)
    openapi.install(app)
    return app


app = create_app()
