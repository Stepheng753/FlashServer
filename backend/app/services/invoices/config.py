import os
import pytz

from ... import settings

DB_PATH = os.path.join(settings.DATA_DIR, "invoices.db")

APP_TIMEZONE = pytz.timezone("America/Los_Angeles")

DEFAULT_CURRENCY = "$"
DEFAULT_DUE_DAYS = 14

DEFAULT_SENDER = {
    "name": "Stephen Giang",
    "email": "stepheng753@gmail.com",
    "phone": "",
    "address": "",
    "website": "",
    "payment_instructions": "Zelle: stepheng753@gmail.com\nVenmo: @Stephen-Giang",
    "default_notes": "Thank you for your business! Please remit payment within the specified due date.",
    "is_default": 1
}
