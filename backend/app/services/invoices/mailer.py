"""Builds invoice email drafts and sends them, with the PDF attached, via the Gmail API."""
import base64
import re
from datetime import datetime, timedelta
from email.message import EmailMessage
from email.utils import formataddr
from html import escape

from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

from ..tutoring import config as google_config
from ..tutoring.google_auth import get_credentials
from .pdf import generate_invoice_pdf
from .richtext import to_html, to_text

DEFAULT_SUBJECT = "Invoice {invoice_number} from {sender_name}"
DEFAULT_MESSAGE = (
    "Hi {client_name},\n\n"
    "I have attached invoice {invoice_number} for {total}, due {due_date}. "
    "If you have any questions about remitting payment, please let me know. Thank you!"
)
# Applied to the whole body so mail looks like it was written in Gmail with this font
BODY_STYLE = "font-family:'times new roman',serif;font-size:small"

EMAIL_RE = re.compile(r"^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$")


class EmailAuthError(Exception):
    """Raised when no usable Google credentials are available."""


def pdf_filename(invoice):
    inv_num = invoice.get("invoice_number") or f"invoice_{invoice.get('id')}"
    client_name = invoice.get("client_name_snapshot") or "Client"
    safe_client = "".join(c for c in client_name if c.isalnum() or c in (" ", "-", "_")).strip()
    return f"{inv_num} - {safe_client}.pdf" if safe_client else f"{inv_num}.pdf"


def parse_addresses(value):
    """Splits a comma/semicolon separated string into addresses; raises ValueError on a bad one."""
    addresses = [a.strip() for a in re.split(r"[,;]", value or "") if a.strip()]
    for address in addresses:
        if not EMAIL_RE.match(address):
            raise ValueError(f"Invalid email address: {address}")
    return addresses


def _parse_date(value):
    try:
        return datetime.strptime(value or "", "%Y-%m-%d")
    except ValueError:
        return None


def fill_placeholders(template, invoice, html=False):
    """Replaces {tokens} with invoice values. Unknown tokens are left as typed."""
    issued = _parse_date(invoice.get("issue_date"))
    due = _parse_date(invoice.get("due_date"))
    last_month = issued.replace(day=1) - timedelta(days=1) if issued else None
    values = {
        "invoice_number": invoice.get("invoice_number") or "",
        "client_name": invoice.get("client_name_snapshot") or "",
        "sender_name": invoice.get("sender_name_snapshot") or "",
        "total": f"${float(invoice.get('total_amount') or 0):,.2f}",
        "issue_date": issued.strftime("%B %-d, %Y") if issued else "",
        "due_date": due.strftime("%B %-d, %Y") if due else "",
        "month": issued.strftime("%B") if issued else "",
        "last_month": last_month.strftime("%B") if last_month else "",
        "year": issued.strftime("%Y") if issued else "",
    }
    if html:
        values = {k: escape(v, quote=False) for k, v in values.items()}
    return re.sub(r"\{(\w+)\}", lambda m: values.get(m.group(1), m.group(0)), template)


def build_draft(invoice, preset=None):
    """Pre-fills the send form from the preset's saved email fields, falling back to defaults."""
    preset = preset or {}
    client_email = (invoice.get("client_info") or {}).get("email") or invoice.get("current_client_email") or ""
    message = fill_placeholders(to_html(preset.get("email_message") or DEFAULT_MESSAGE), invoice, html=True)
    signature = to_html(invoice.get("email_signature"))
    if signature:
        message = f"{message}<br><br>{signature}"
    return {
        "to": preset.get("email_to") or client_email,
        "cc": preset.get("email_cc") or "",
        "subject": fill_placeholders(preset.get("email_subject") or DEFAULT_SUBJECT, invoice),
        "message": message,
        "attachment": pdf_filename(invoice),
        "preset_name": preset.get("preset_name"),
    }


def build_message(invoice, to, cc, subject, message):
    """Returns an EmailMessage with HTML and plain-text bodies and the invoice PDF attached."""
    to_list = parse_addresses(to)
    cc_list = parse_addresses(cc)
    if not to_list:
        raise ValueError("At least one recipient is required.")
    subject = " ".join((subject or "").split())
    if not subject:
        raise ValueError("Subject is required.")

    email_message = EmailMessage()
    email_message["To"] = ", ".join(to_list)
    if cc_list:
        email_message["Cc"] = ", ".join(cc_list)
    email_message["Subject"] = subject

    # Gmail always sends from the authorized account; this only sets the display name and replies.
    sender_name = invoice.get("sender_name_snapshot") or ""
    account = google_config.NOTIFICATION_EMAIL
    if account and sender_name:
        email_message["From"] = formataddr((sender_name, account))
    reply_to = ((invoice.get("sender_info") or {}).get("email") or "").strip()
    if reply_to and EMAIL_RE.match(reply_to) and reply_to != account:
        email_message["Reply-To"] = reply_to

    body = to_html(message)
    email_message.set_content(to_text(body))
    email_message.add_alternative(f'<div dir="ltr" style="{BODY_STYLE}">{body}</div>', subtype="html")
    email_message.add_attachment(
        generate_invoice_pdf(invoice).getvalue(),
        maintype="application",
        subtype="pdf",
        filename=pdf_filename(invoice),
    )
    return email_message


def _gmail_request(invoice, to, cc, subject, message):
    """The Gmail client and the encoded message, shared by sending and drafting."""
    email_message = build_message(invoice, to, cc, subject, message)
    creds = get_credentials()
    if not creds:
        raise EmailAuthError("Google authorization expired. Re-authorize at /api/tutoring/oauth/login.")
    service = build("gmail", "v1", credentials=creds)
    return service, {"raw": base64.urlsafe_b64encode(email_message.as_bytes()).decode()}


def send_invoice_email(invoice, to, cc, subject, message):
    """Sends the invoice email and returns the Gmail message ID."""
    service, body = _gmail_request(invoice, to, cc, subject, message)
    sent = service.users().messages().send(userId="me", body=body).execute()
    return sent.get("id")


def save_invoice_draft(invoice, to, cc, subject, message):
    """Saves the invoice email to Gmail drafts and returns the draft ID."""
    service, body = _gmail_request(invoice, to, cc, subject, message)
    try:
        draft = service.users().drafts().create(userId="me", body={"message": body}).execute()
    except HttpError as e:
        # A token granted before drafts were added only has permission to send
        if e.resp.status == 403:
            raise EmailAuthError("Google has not allowed drafts yet. Re-authorize at /api/tutoring/oauth/login.")
        raise
    return draft.get("id")
