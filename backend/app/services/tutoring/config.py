"""Tutoring settings, read on every access so edits apply without a restart."""
import os

import pytz

from ... import credentials, settings

PST = pytz.timezone('America/Los_Angeles')

APP_KEYS = ('GOOGLE_CALENDAR_ID', 'PAY_PARENT_FOLDER_ID', 'TEMPLATE_SHEET_ID', 'NOTIFICATION_EMAIL', 'APP_HOST')
TWILIO_KEYS = {
    'TWILIO_ACCOUNT_SID': 'account_sid',
    'TWILIO_API_KEY_SID': 'api_key_sid',
    'TWILIO_API_SECRET': 'api_secret',
    'TWILIO_FROM_NUMBER': 'from_number',
}


def get_config():
    return credentials.app_config()


def __getattr__(name):
    if name == 'CONFIG':
        return get_config()
    if name in APP_KEYS:
        return get_config().get(name)
    if name in TWILIO_KEYS:
        return credentials.load('twilio').get(TWILIO_KEYS[name])
    if name == 'OAUTH_FILE':
        return credentials.credential_path('google_oauth')
    if name == 'TOKEN_FILE':
        return credentials.credential_path('google_token')
    if name == 'TEXT_LOG_FILE':
        return os.path.join(settings.LOGS_DIR, 'text_messages.log')
    raise AttributeError(f"module '{__name__}' has no attribute '{name}'")
