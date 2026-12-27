"""Request body helpers matching Flask's get_json() behaviour."""
import json
from typing import Any

from fastapi import Request


def _parse(raw: bytes) -> dict[str, Any]:
    try:
        data = json.loads(raw)
    except ValueError:
        return {}
    return data if isinstance(data, dict) else {}


def is_json(request: Request) -> bool:
    mimetype = request.headers.get("content-type", "").split(";")[0].strip().lower()
    return mimetype == "application/json" or (mimetype.startswith("application/") and mimetype.endswith("+json"))


async def any_body(request: Request) -> dict[str, Any]:
    """JSON body whatever the content type (get_json(force=True, silent=True))."""
    return _parse(await request.body())


async def json_body(request: Request) -> dict[str, Any]:
    """JSON body only with a JSON content type (get_json(silent=True))."""
    return _parse(await request.body()) if is_json(request) else {}
