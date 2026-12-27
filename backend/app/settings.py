"""Filesystem locations. Only non-secret environment overrides (used by tests and Docker)."""
import os

APP_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(os.path.dirname(APP_DIR))

CONFIG_DIR = os.environ.get("FLASH_CONFIG_DIR") or os.path.join(ROOT_DIR, "config")
CREDENTIALS_DIR = os.path.join(CONFIG_DIR, "credentials")
DATA_DIR = os.environ.get("FLASH_DATA_DIR") or os.path.join(ROOT_DIR, "backend", "data")
LOGS_DIR = os.path.join(DATA_DIR, "logs")

APP_CONFIG_FILE = os.path.join(CONFIG_DIR, "app.json")
DATABASES = ("tasks.db", "invoices.db", "finance.db")


def allow_missing() -> bool:
    """Tests opt out of the startup check for credentials and databases."""
    return os.environ.get("FLASH_ALLOW_MISSING") == "1"
