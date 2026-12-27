"""Login, logout and the current user."""
from fastapi import APIRouter, Depends, Request

from .. import auth
from ..deps import json_body
from ..responses import reply

router = APIRouter(prefix="/api/auth", tags=["Auth"])

COOKIE = {"path": "/", "httponly": True, "secure": True, "samesite": "lax"}


@router.post("/login")
def login(data: dict = Depends(json_body)):
    """Exchanges {username, password} (JSON) for a session cookie."""
    username, password = data.get("username"), data.get("password")
    if not isinstance(username, str) or not isinstance(password, str) or not auth.check_password(username, password):
        return reply({"error": "Invalid username or password."}, 401)
    response = reply({"success": True, "username": auth.stored_credentials()[0]})
    response.set_cookie(auth.SESSION_COOKIE, auth.make_session(), max_age=auth.SESSION_MAX_AGE, **COOKIE)
    return response


@router.post("/logout")
def logout():
    response = reply({"success": True})
    response.delete_cookie(auth.SESSION_COOKIE, **COOKIE)
    return response


@router.get("/me")
def me(request: Request):
    return reply({"username": auth.current_user(request)})
