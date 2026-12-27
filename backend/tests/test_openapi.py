"""Every route is under /api and documented."""
import re

from app.main import app
from tests.support import Client

UNDOCUMENTED_OK = {"/api/docs", "/api/openapi.json"}


def spec():
    return Client().get("/api/openapi.json").get_json()


def test_every_route_is_under_api():
    assert all(route.path.startswith("/api/") for route in app.routes)


def test_every_operation_has_a_summary_and_responses():
    for path, item in spec()["paths"].items():
        for method, operation in item.items():
            assert operation.get("summary") or operation.get("description"), f"{method} {path}"
            assert operation.get("responses"), f"{method} {path}"


def test_path_parameters_are_declared():
    for path, item in spec()["paths"].items():
        for method, operation in item.items():
            declared = {p["name"] for p in operation.get("parameters", []) if p.get("in") == "path"}
            for name in re.findall(r"{(\w+)", path):
                assert name in declared, f"{method} {path} misses {name}"


def test_hand_written_docs_match_real_routes():
    import json

    from app.openapi import OPS_FILE

    with open(OPS_FILE, encoding="utf-8") as f:
        documented = json.load(f)["paths"]
    live = {re.sub(r":\w+}", "}", path): set(item) for path, item in spec()["paths"].items()}
    for path, item in documented.items():
        assert set(item) <= live.get(path, set()), path


def test_security_schemes():
    assert set(spec()["components"]["securitySchemes"]) == {"basicAuth", "sessionCookie"}


def test_docs_require_login():
    anonymous = Client(authenticated=False)
    assert anonymous.get("/api/openapi.json").status_code == 401
    assert anonymous.get("/api/docs").status_code == 401
    redirect = anonymous.get("/api/docs", headers={"Accept": "text/html"})
    assert redirect.status_code == 302 and redirect.headers["location"].startswith("/login")
    assert Client().get("/api/docs").status_code == 200


def test_browser_cached_basic_auth_does_not_sign_in():
    """After "Log out" a browser can still send the old Basic header; only scripts may use it."""
    script = Client()
    assert script.get("/api/auth/me").status_code == 200
    assert script.get("/api/auth/me", headers={"Sec-Fetch-Mode": "cors", "Sec-Fetch-Site": "same-origin"}).status_code == 401
    assert script.get("/api/auth/me", headers={"Sec-Fetch-Mode": "navigate", "Sec-Fetch-Site": "none"}).status_code == 401
