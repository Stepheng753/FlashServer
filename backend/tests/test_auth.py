"""Sessions, Basic auth, CSRF, credential files and the startup check."""
import json
import os

import pytest

from app import cli, credentials, settings, startup
from app.services.finance import db as finance_db
from app.services.finance.simplefin import migrate_access_url
from tests.conftest import TEST_PASSWORD, TEST_USER
from tests.support import Client

LOGIN = {"username": TEST_USER, "password": TEST_PASSWORD}


def browser():
    return Client(authenticated=False)


def test_login_sets_a_hardened_cookie_that_grants_access():
    client = browser()
    assert client.get("/api/todo/categories").status_code == 401
    response = client.post("/api/auth/login", json=LOGIN)
    assert response.status_code == 200
    cookie = response.headers["set-cookie"].lower()
    assert all(flag in cookie for flag in ("httponly", "secure", "samesite=lax"))
    assert client.get("/api/todo/categories").status_code == 200
    assert client.get("/api/auth/me").get_json() == {"username": TEST_USER}
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401


def test_wrong_password_and_non_string_values_are_refused():
    for body in ({**LOGIN, "password": "no"}, {"username": 1, "password": 2}, {}):
        assert browser().post("/api/auth/login", json=body).status_code == 401


def test_401_never_triggers_the_browser_popup():
    response = browser().get("/api/finance/summary")
    assert response.status_code == 401
    assert "www-authenticate" not in response.headers
    assert "error" in response.get_json()


def test_basic_auth_works_for_cron():
    assert Client().post("/api/invoices/recurring/run").status_code == 200


def test_forged_cookie_and_password_change_end_the_session():
    client = browser()
    client.http.cookies.set("flash_session", "forged")
    assert client.get("/api/todo/categories").status_code == 401
    client = browser()
    client.post("/api/auth/login", json=LOGIN)
    credentials.save("auth", {"username": TEST_USER, "password": "changed"})
    assert client.get("/api/todo/categories").status_code == 401


@pytest.mark.parametrize("headers", [
    {"Origin": "https://evil.example"},
    {"Origin": "https://other.testserver"},
    {"Origin": "null"},
    {"Sec-Fetch-Site": "cross-site"},
    {"Sec-Fetch-Site": "same-site"},
])
def test_cross_site_writes_are_refused(headers):
    client = browser()
    client.post("/api/auth/login", json=LOGIN)
    assert client.post("/api/todo/archive-all", headers=headers).status_code == 403


def test_same_origin_writes_are_allowed():
    client = browser()
    client.post("/api/auth/login", json=LOGIN)
    assert client.post("/api/todo/archive-all", headers={"Origin": "https://testserver"}).status_code == 200


def test_unconfigured_login_is_a_500():
    os.unlink(credentials.credential_path("auth"))
    assert Client().get("/api/todo/categories").status_code == 500


def test_session_key_is_generated_once_and_private():
    first = credentials.session_secret()
    assert credentials.session_secret() == first
    assert os.stat(credentials.credential_path("session")).st_mode & 0o777 == 0o600


def test_startup_refuses_missing_files(monkeypatch):
    monkeypatch.delenv("FLASH_ALLOW_MISSING")
    os.unlink(os.path.join(settings.DATA_DIR, "finance.db"))
    with pytest.raises(RuntimeError, match="finance.db"):
        startup.start()


def test_simplefin_url_moves_from_the_database_to_credentials():
    finance_db.set_setting("simplefin_access_url", "https://u:p@bridge.example/simplefin")
    migrate_access_url()
    assert credentials.load("simplefin")["access_url"] == "https://u:p@bridge.example/simplefin"
    assert finance_db.get_setting("simplefin_access_url", "") == ""


def test_migrate_converts_the_old_config_without_overwriting(tmp_path):
    os.unlink(settings.APP_CONFIG_FILE)
    (tmp_path / "config.json").write_text(json.dumps({
        "GOOGLE_CALENDAR_ID": "cal", "USERNAME": "old", "TWILIO_ACCOUNT_SID": "AC", "TWILIO_API_KEY_SID": "SK",
        "TWILIO_FROM_NUMBER": "+1", "OAUTH_FILE": "client.json"}))
    (tmp_path / "secrets.json").write_text(json.dumps({
        "PASSWORD": "pw", "TWILIO_API_SECRET": "shh", "SIMPLEFIN_ACCESS_URL": "https://x"}))
    (tmp_path / "client.json").write_text(json.dumps({"web": {"client_id": "id"}}))
    cli.migrate(str(tmp_path))
    assert credentials.app_config() == {"GOOGLE_CALENDAR_ID": "cal"}
    assert credentials.load("auth")["username"] == TEST_USER  # existing file kept
    assert credentials.load("twilio")["api_secret"] == "shh"
    assert credentials.load("simplefin") == {"access_url": "https://x"}
    assert credentials.load("google_oauth") == {"web": {"client_id": "id"}}


def test_token_pickle_converts_to_json(tmp_path):
    import pickle

    from google.oauth2.credentials import Credentials

    path = tmp_path / "token.pickle"
    path.write_bytes(pickle.dumps(Credentials("t", refresh_token="r", client_id="c", client_secret="s",
                                              token_uri="https://oauth2.example/token")))
    cli.convert_token(str(path))
    stored = credentials.load("google_token")
    assert (stored["token"], stored["refresh_token"]) == ("t", "r")


@pytest.mark.parametrize("host", ["testserver/api/health?", "testserver/x#", "testserver?"])
def test_a_crafted_host_header_cannot_skip_authentication(host):
    assert browser().get("/api/finance/summary", headers={"Host": host}).status_code == 401


def test_whoami_reports_only_a_valid_session():
    client = browser()
    assert client.get("/api/whoami").get_json() == {"authenticated": False}
    client.http.cookies.set("flash_session", "forged")
    response = client.get("/api/whoami")
    assert (response.status_code, response.get_json()) == (200, {"authenticated": False})
    assert Client().get("/api/whoami").get_json() == {"authenticated": False}  # Basic is not a session
    client = browser()
    client.post("/api/auth/login", json=LOGIN)
    assert client.get("/api/whoami").get_json() == {"authenticated": True}


def test_whoami_is_readable_by_the_portfolio_only():
    portfolio = "https://stepheng753.com"
    www = "https://www.stepheng753.com"
    assert browser().get("/api/whoami", headers={"Origin": www}).headers["access-control-allow-origin"] == www
    headers = browser().get("/api/whoami", headers={"Origin": portfolio}).headers
    assert headers["access-control-allow-origin"] == portfolio
    assert headers["access-control-allow-credentials"] == "true"
    assert (headers["cache-control"], headers["vary"]) == ("no-store", "Origin")
    for origin in ("https://evil.example", "http://stepheng753.com"):
        assert "access-control-allow-origin" not in browser().get("/api/whoami", headers={"Origin": origin}).headers
    assert "access-control-allow-origin" not in Client().get("/api/todo/categories", headers={"Origin": portfolio}).headers
