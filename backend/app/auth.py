"""Session cookie and HTTP Basic authentication, plus the same-origin CSRF check."""
import base64
import binascii
import hashlib
import hmac
from urllib.parse import quote, urlsplit

from itsdangerous import BadSignature, URLSafeTimedSerializer
from starlette.requests import Request
from starlette.responses import JSONResponse, RedirectResponse, Response

from . import credentials

SESSION_COOKIE = "flash_session"
SESSION_MAX_AGE = 30 * 24 * 3600
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
PUBLIC_PATHS = {"/api/health", "/api/auth/login", "/api/auth/logout", "/api/whoami", "/api/tutoring/oauth/callback"}
DOCS_PATHS = {"/api/docs"}


def stored_credentials() -> tuple[str | None, str | None]:
    data = credentials.load("auth")
    return data.get("username"), data.get("password")


def check_password(username: str, password: str) -> bool:
    valid_user, valid_pass = stored_credentials()
    if not valid_user or not valid_pass:
        return False
    user_ok = hmac.compare_digest(username.lower().encode(), valid_user.lower().encode())
    pass_ok = hmac.compare_digest(password.encode(), valid_pass.encode())
    return user_ok and pass_ok


def _serializer() -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(credentials.session_secret(), salt="session")


def _fingerprint(password: str) -> str:
    """Ties a session to the password, so changing it signs everyone out."""
    key = credentials.session_secret().encode()
    return hmac.new(key, password.encode(), hashlib.sha256).hexdigest()[:16]


def make_session() -> str:
    username, password = stored_credentials()
    return _serializer().dumps({"u": username, "p": _fingerprint(password or "")})


def session_user(token: str | None) -> str | None:
    if not token:
        return None
    try:
        data = _serializer().loads(token, max_age=SESSION_MAX_AGE)
    except BadSignature:
        return None
    username, password = stored_credentials()
    if not username or not password or data.get("u") != username or data.get("p") != _fingerprint(password):
        return None
    return username


def basic_user(header: str | None) -> str | None:
    if not header or not header.startswith("Basic "):
        return None
    try:
        username, password = base64.b64decode(header.split(" ", 1)[1], validate=True).decode().split(":", 1)
    except (binascii.Error, ValueError):
        return None
    return username if check_password(username, password) else None


def current_user(request: Request) -> str | None:
    user = session_user(request.cookies.get(SESSION_COOKIE))
    if user:
        return user
    # Basic is for scripts (cron). Browsers remember it and keep sending it after "Log out", so ignore
    # it from them: every current browser marks its requests with Sec-Fetch-* headers.
    if "sec-fetch-mode" in request.headers or "sec-fetch-site" in request.headers:
        return None
    return basic_user(request.headers.get("authorization"))


def is_cross_site(request: Request) -> bool:
    """True when a browser says the request comes from another origin. Scripts send neither header."""
    origin = request.headers.get("origin")
    if origin is not None:
        return urlsplit(origin).netloc.lower() != request.headers.get("host", "").lower()
    return request.headers.get("sec-fetch-site") not in (None, "same-origin", "none")


def error(message: str, status: int) -> JSONResponse:
    return JSONResponse({"error": message}, status_code=status)


def guard(request: Request) -> Response | None:
    """Returns the response that rejects a request, or None to let it through."""
    # The routed path, not request.url.path, which is rebuilt using the client's Host header
    path = request.scope["path"]
    if not path.startswith("/api/"):
        return None
    if request.method not in SAFE_METHODS and is_cross_site(request):
        return error("Cross-site request refused.", 403)
    if path in PUBLIC_PATHS:
        return None
    if not all(stored_credentials()):
        return error("Authentication credentials not configured on server (config/credentials/auth.json).", 500)
    if current_user(request):
        return None
    if path in DOCS_PATHS and "text/html" in request.headers.get("accept", ""):
        return RedirectResponse(f"/login?next={quote(path)}", status_code=302)
    # Deliberately no WWW-Authenticate header: browsers must not show their own password popup
    return error("Could not verify!", 401)
