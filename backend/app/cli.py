"""Maintenance commands: python -m app.cli <init-db|migrate>

init-db  create empty databases (new installs only)
migrate  convert the pre-restructure config files and Google token.pickle into config/app.json
         and config/credentials/*.json. Existing new files are never overwritten and the old
         files are left in place.
"""
import json
import os
import pickle
import sys

from . import credentials, settings

APP_KEYS = ("GOOGLE_CALENDAR_ID", "PAY_PARENT_FOLDER_ID", "TEMPLATE_SHEET_ID", "NOTIFICATION_EMAIL",
            "APP_HOST", "HOURS_CALENDARS")


def _say(message: str) -> None:
    print(message, flush=True)


def _write_credential(name: str, data: dict) -> None:
    if os.path.exists(credentials.credential_path(name)):
        _say(f"kept    credentials/{name}.json (already exists)")
    elif not all(data.values()):
        _say(f"SKIPPED credentials/{name}.json (values missing: {', '.join(k for k, v in data.items() if not v)})")
    else:
        credentials.save(name, data)
        _say(f"wrote   credentials/{name}.json")


def convert_token(pickle_path: str) -> None:
    """Writes google_token.json from a token.pickle. Only run on a pickle this server created."""
    if os.path.exists(credentials.credential_path("google_token")):
        _say("kept    credentials/google_token.json (already exists)")
        return
    with open(pickle_path, "rb") as f:
        creds = pickle.load(f)
    credentials.save("google_token", json.loads(creds.to_json()))
    _say(f"wrote   credentials/google_token.json (from {pickle_path})")


def migrate(config_dir: str = settings.CONFIG_DIR) -> None:
    config = credentials.read_json(os.path.join(config_dir, "config.json"))
    secrets = credentials.read_json(os.path.join(config_dir, "secrets.json"))

    if os.path.exists(settings.APP_CONFIG_FILE):
        _say("kept    app.json (already exists)")
    elif config:
        with open(settings.APP_CONFIG_FILE, "w", encoding="utf-8") as f:
            json.dump({k: config[k] for k in APP_KEYS if k in config}, f, indent=2)
            f.write("\n")
        _say("wrote   app.json")
    else:
        _say("SKIPPED app.json (no config.json found)")

    _write_credential("auth", {
        "username": secrets.get("USERNAME") or config.get("USERNAME"),
        "password": secrets.get("PASSWORD"),
    })
    _write_credential("twilio", {
        "account_sid": config.get("TWILIO_ACCOUNT_SID"),
        "api_key_sid": config.get("TWILIO_API_KEY_SID"),
        "api_secret": secrets.get("TWILIO_API_SECRET"),
        "from_number": config.get("TWILIO_FROM_NUMBER"),
    })
    if secrets.get("SIMPLEFIN_ACCESS_URL"):
        _write_credential("simplefin", {"access_url": secrets["SIMPLEFIN_ACCESS_URL"]})

    oauth_file = os.path.join(config_dir, config.get("OAUTH_FILE") or "StephenG753-OAuth.json")
    oauth = credentials.read_json(oauth_file)
    if oauth:
        _write_credential("google_oauth", oauth)
    else:
        _say(f"SKIPPED credentials/google_oauth.json ({oauth_file} not found)")

    pickle_path = os.path.join(credentials.settings.CREDENTIALS_DIR, "token.pickle")
    if os.path.exists(pickle_path):
        convert_token(pickle_path)
    else:
        _say(f"SKIPPED credentials/google_token.json (copy token.pickle to {pickle_path} to convert it)")


def main(argv: list[str]) -> int:
    command = argv[0] if argv else ""
    if command == "migrate":
        migrate()
    elif command == "init-db":
        from .startup import init_databases
        os.makedirs(settings.DATA_DIR, exist_ok=True)
        init_databases()
        _say(f"databases ready in {settings.DATA_DIR}")
    else:
        _say(__doc__)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
