import os
import pytz

from ... import credentials, settings

DB_PATH = os.path.join(settings.DATA_DIR, "finance.db")

APP_TIMEZONE = pytz.timezone("America/Los_Angeles")

SIMPLEFIN_CLAIM_BASE_URL = "https://beta-bridge.simplefin.org/simplefin/claim"
SIMPLEFIN_AUTH_KEY = "simplefin_access_url"
SIMPLEFIN_CLAIM_KEY = "simplefin_claim_token"
SIMPLEFIN_LAST_SYNC_KEY = "simplefin_last_sync"


def get_access_url_credential() -> str:
    return credentials.load("simplefin").get("access_url") or ""


def save_access_url_credential(value: str) -> None:
    """Stores the SimpleFIN Access URL in config/credentials/simplefin.json ('' disconnects)."""
    credentials.save("simplefin", {"access_url": value})
