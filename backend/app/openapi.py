"""Overlays the hand-written endpoint documentation on the generated OpenAPI schema."""
import json
import os
import re

from fastapi import FastAPI
from fastapi.openapi.utils import get_openapi

from . import settings

OPS_FILE = os.path.join(settings.APP_DIR, "openapi_ops.json")


def install(app: FastAPI) -> None:
    def build():
        if app.openapi_schema:
            return app.openapi_schema
        with open(OPS_FILE, encoding="utf-8") as f:
            docs = json.load(f)
        schema = get_openapi(title=app.title, version=app.version, routes=app.routes, tags=docs["tags"])
        for path, methods in schema["paths"].items():
            documented = docs["paths"].get(re.sub(r":\w+}", "}", path), {})
            for method, operation in methods.items():
                operation.update(documented.get(method, {}))
        schema.setdefault("components", {})["securitySchemes"] = {
            "basicAuth": {"type": "http", "scheme": "basic"},
            "sessionCookie": {"type": "apiKey", "in": "cookie", "name": "flash_session"},
        }
        schema["security"] = [{"basicAuth": []}, {"sessionCookie": []}]
        app.openapi_schema = schema
        return schema

    app.openapi = build
