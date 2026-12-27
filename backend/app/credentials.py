"""JSON config and credential files. Writes are atomic and locked across worker processes."""
import fcntl
import json
import os
import secrets
import tempfile
from contextlib import contextmanager

from . import settings


def read_json(path: str) -> dict:
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def credential_path(name: str) -> str:
    return os.path.join(settings.CREDENTIALS_DIR, f"{name}.json")


def load(name: str) -> dict:
    return read_json(credential_path(name))


@contextmanager
def _locked():
    os.makedirs(settings.CREDENTIALS_DIR, exist_ok=True)
    with open(os.path.join(settings.CREDENTIALS_DIR, ".lock"), "a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(lock, fcntl.LOCK_UN)


def _write(name: str, data: dict) -> None:
    # mkstemp creates the file 0600; rename makes readers see the old or new file, never half of one
    fd, tmp = tempfile.mkstemp(dir=settings.CREDENTIALS_DIR, prefix=f".{name}-")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
            f.write("\n")
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, credential_path(name))
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def save(name: str, data: dict) -> None:
    with _locked():
        _write(name, data)


def session_secret() -> str:
    """The session signing key, generated on first use."""
    secret = load("session").get("secret")
    if secret:
        return secret
    with _locked():
        secret = load("session").get("secret")
        if not secret:
            secret = secrets.token_urlsafe(48)
            _write("session", {"secret": secret})
    return secret


def app_config() -> dict:
    return read_json(settings.APP_CONFIG_FILE)
