"""FlashServer API. Every route lives under /api."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.openapi.docs import get_swagger_ui_html
from fastapi.responses import HTMLResponse
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException

from . import auth, openapi, startup
from .responses import reply
from .routers import auth as auth_router
from .routers import finance, invoices, monitor, todo, tutoring

logger = logging.getLogger("flashserver")

# Follows the site's theme choice. Inverting keeps Swagger itself untouched.
DOCS_DARK = """<style>html.dark{filter:invert(.9) hue-rotate(180deg);background:#fff}</style>
<script>
var t = localStorage.getItem('theme');
if (t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches) document.documentElement.classList.add('dark');
</script>
"""


@asynccontextmanager
async def lifespan(app: FastAPI):
    startup.start()
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="Flash Server API", version="2.0.0", lifespan=lifespan, redirect_slashes=False,
        docs_url=None, openapi_url="/api/openapi.json", redoc_url=None, swagger_ui_oauth2_redirect_url=None,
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

    @app.get("/api/docs", include_in_schema=False)
    def docs():
        page = get_swagger_ui_html(
            openapi_url="/api/openapi.json", title="Flash Server - API Docs", swagger_favicon_url="/static/flash.png",
        ).body.decode()
        return HTMLResponse(page.replace("</head>", DOCS_DARK + "</head>"))

    for module in (auth_router, todo, invoices, finance, tutoring, monitor):
        app.include_router(module.router)
    openapi.install(app)
    return app


app = create_app()
