"""Startup checks and database initialisation."""
import fcntl
import os

from . import credentials, settings
from .services.finance import db as finance_db
from .services.finance.simplefin import migrate_access_url
from .services.invoices import db as invoices_db
from .services.todo import db as todo_db


def missing_files() -> list[str]:
    required = [settings.APP_CONFIG_FILE]
    required += [os.path.join(settings.DATA_DIR, name) for name in settings.DATABASES]
    missing = [path for path in required if not os.path.isfile(path)]
    auth = credentials.load("auth")
    if not auth.get("username") or not auth.get("password"):
        missing.append(credentials.credential_path("auth"))
    return missing


def init_databases() -> None:
    """Creates and upgrades the schemas, one worker process at a time."""
    os.makedirs(settings.LOGS_DIR, exist_ok=True)
    with open(os.path.join(settings.DATA_DIR, ".init.lock"), "a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            todo_db.init_db()
            invoices_db.init_db()
            finance_db.init_db()
            migrate_access_url()
        finally:
            fcntl.flock(lock, fcntl.LOCK_UN)


def start() -> None:
    if not settings.allow_missing():
        missing = missing_files()
        if missing:
            raise RuntimeError(
                "Refusing to start; missing or incomplete: " + ", ".join(missing)
                + ". See docs/MIGRATION.md (existing server) or docs/SETUP.md (new install)."
            )
    init_databases()
