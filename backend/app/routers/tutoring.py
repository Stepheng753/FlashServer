"""Tutoring billing endpoints and the Google OAuth flow."""
import datetime
import logging
import secrets

from fastapi import APIRouter, Depends, Request
from fastapi.responses import PlainTextResponse, RedirectResponse
from itsdangerous import BadSignature, URLSafeTimedSerializer

from .. import credentials
from ..deps import json_body
from ..responses import reply
from ..services.tutoring import config
from ..services.tutoring.config import PST
from ..services.tutoring.google_auth import (
    get_credentials,
    initiate_oauth_flow,
    process_oauth_callback,
    get_redirect_uri
)
from ..services.tutoring.calendar_api import calculate_tutoring_hours
from ..services.tutoring.drive_sheets_api import (
    copy_template_sheet,
    get_previous_balances as fetch_previous_balances,
    update_sheet_hours_and_balances,
    update_sheet_pay_status,
    get_pending_text_recipients,
    get_sheet_details,
    find_current_week_sheet,
    find_current_week_sheets,
    get_or_create_year_folder,
    get_drive_service
)
from ..services.tutoring.twilio_api import send_sms, get_text_logs as read_text_logs
from ..services.tutoring.email_api import send_calculation_email

router = APIRouter(prefix="/api/tutoring", tags=["Tutoring"])


def calculate_billing_dates():
    """
    Calculates previous Monday (if today is Monday, calculates the previous Monday 7 days back)
    and the following Sunday.
    """
    now = datetime.datetime.now(PST)
    today = now.date()
    weekday = today.weekday()  # Monday=0, Sunday=6

    days_since_prev_monday = 7 if weekday == 0 else weekday
    prev_monday = today - datetime.timedelta(days=days_since_prev_monday)
    prev_sunday = prev_monday + datetime.timedelta(days=6)

    return {
        "start_date": prev_monday.strftime("%m.%d.%y"),
        "end_date": prev_sunday.strftime("%m.%d.%y"),
        "start_date_full": prev_monday.isoformat(),
        "end_date_full": prev_sunday.isoformat()
    }


def oauth_login_url(request: Request) -> str:
    return f"{str(request.base_url).rstrip('/')}/api/tutoring/oauth/login"


def require_google_creds(request: Request):
    """Returns (credentials, None) or (None, the 401 response to send)."""
    creds = get_credentials()
    if not creds:
        return None, reply({
            "status": "unauthenticated",
            "message": "Google credentials missing or expired. Please authorize at /api/tutoring/oauth/login.",
            "auth_url": oauth_login_url(request)
        }, 401)
    return creds, None


STATE_COOKIE = "flash_oauth"
STATE_MAX_AGE = 600


def _state_serializer():
    return URLSafeTimedSerializer(credentials.session_secret(), salt="oauth-state")


@router.get("/oauth/login")
def oauth_login(request: Request):
    """Starts Google authorization, remembering a single-use state for the callback."""
    redirect_uri = get_redirect_uri(request.url.netloc)
    try:
        state = secrets.token_urlsafe(24)
        auth_url, verifier = initiate_oauth_flow(redirect_uri, state)
    except Exception as e:
        return reply({"status": "error", "message": f"Failed to initiate OAuth flow: {str(e)}"}, 500)
    response = RedirectResponse(auth_url, status_code=302)
    response.set_cookie(
        STATE_COOKIE, _state_serializer().dumps({"s": state, "v": verifier}),
        max_age=STATE_MAX_AGE, path="/api/tutoring/oauth", httponly=True, secure=True, samesite="lax"
    )
    return response


@router.get("/oauth/callback")
def oauth_callback(request: Request):
    """Public: Google redirects here. Accepted only with the state issued to this browser."""
    try:
        saved = _state_serializer().loads(request.cookies.get(STATE_COOKIE, ""), max_age=STATE_MAX_AGE)
    except BadSignature:
        saved = {}
    state = request.query_params.get("state", "")
    if not saved.get("s") or not secrets.compare_digest(saved["s"].encode(), state.encode()):
        return reply({"status": "error", "message": "OAuth callback failed: invalid or expired state."}, 400)
    if "code" not in request.query_params:
        return reply({"status": "error", "message": "OAuth callback failed: no authorization code."}, 400)
    redirect_uri = get_redirect_uri(request.url.netloc)
    try:
        process_oauth_callback(redirect_uri, f"{redirect_uri}?{request.url.query}", state, saved.get("v"))
    except Exception as e:
        return reply({"status": "error", "message": f"OAuth callback failed: {str(e)}"}, 400)
    response = RedirectResponse("/tutoring", status_code=302)
    response.delete_cookie(STATE_COOKIE, path="/api/tutoring/oauth")
    return response


_YEAR_FOLDER_CACHE = {}


def resolve_year_folder_url(creds, year_str):
    """Retrieves and caches the Google Drive URL for the given calendar year folder."""
    if year_str in _YEAR_FOLDER_CACHE:
        return _YEAR_FOLDER_CACHE[year_str]
    if not creds or not creds.valid:
        return None
    try:
        drive_svc = get_drive_service(creds)
        y_id = get_or_create_year_folder(drive_svc, year_str)
        if y_id:
            url = f"https://drive.google.com/drive/folders/{y_id}"
            _YEAR_FOLDER_CACHE[year_str] = url
            return url
    except Exception as e:
        logging.getLogger(__name__).warning(f"Failed to resolve year folder for {year_str}: {e}")
    return None


@router.get("/status")
def tutoring_status(request: Request):
    """Returns live billing dates, Google auth state, current week sheet metadata, and Drive folders."""
    dates = calculate_billing_dates()
    creds = get_credentials()
    is_authenticated = creds is not None and creds.valid
    pay_folder_url = f"https://drive.google.com/drive/folders/{config.PAY_PARENT_FOLDER_ID}" if config.PAY_PARENT_FOLDER_ID else None
    
    current_year = dates["start_date_full"][:4]  # year of the pay period start, matching where sheets are filed
    year_folder_url = resolve_year_folder_url(creds, current_year)

    check_sheet = request.query_params.get('check_sheet', '0') == '1'
    current_sheet = None
    current_sheets = []
    has_multiple_sheets = False
    if is_authenticated and check_sheet:
        try:
            sheet_files = find_current_week_sheets(creds, dates['start_date'], dates['end_date'])
            for sf in sheet_files:
                s_id = sf['id']
                s_name = sf['name']
                is_pending = "CALCULATED" in s_name.upper()
                current_sheets.append({
                    "id": s_id,
                    "name": s_name,
                    "sheet_url": f"https://docs.google.com/spreadsheets/d/{s_id}/edit",
                    "is_pending_review": is_pending,
                    "status_label": "Pending Review (CALCULATED)" if is_pending else "Approved"
                })

            if len(current_sheets) == 1:
                current_sheet = current_sheets[0]
            elif len(current_sheets) > 1:
                has_multiple_sheets = True
                current_sheet = current_sheets[0]
        except Exception as e:
            current_sheet = {"error": str(e)}

    return reply({
        "dates": dates,
        "is_authenticated": is_authenticated,
        "auth_url": oauth_login_url(request) if not is_authenticated else None,
        "pay_parent_folder_id": config.PAY_PARENT_FOLDER_ID,
        "pay_parent_folder_url": pay_folder_url,
        "current_year": current_year,
        "year_folder_url": year_folder_url or pay_folder_url,
        "current_sheet": current_sheet,
        "current_sheets": current_sheets,
        "has_multiple_sheets": has_multiple_sheets
    }, 200)


@router.post("/run-calc")
def run_calc_orchestration(request: Request, req_data: dict = Depends(json_body)):
    """
    Executes the end-to-end Monday pay calculation run:
    1. Computes billing dates.
    2. Calculates Google Calendar hours and retrieves previous week unpaid balances.
       If nobody owes anything, stops here with status "no_balance" (no sheet, no email).
    3. Copies template sheet into Year folder named 'MM.DD.YY - MM.DD.YY CALCULATED'.
    4. Updates spreadsheet with hours and remaining balances.
    5. Sends email notification with summary metrics.
    """
    creds, denied = require_google_creds(request)
    if denied:
        return denied

    start_date = request.query_params.get('start_date') or req_data.get('start_date')
    end_date = request.query_params.get('end_date') or req_data.get('end_date')

    # send_email parameter: defaults to True so cron jobs without parameters automatically send emails
    send_email_raw = request.query_params.get('send_email') if 'send_email' in request.query_params else req_data.get('send_email', True)
    if isinstance(send_email_raw, str):
        send_email = send_email_raw.strip().lower() not in ('false', '0', 'no', 'none', 'off')
    else:
        send_email = bool(send_email_raw)

    if not start_date or not end_date:
        calc_dates = calculate_billing_dates()
        start_date = start_date or calc_dates['start_date']
        end_date = end_date or calc_dates['end_date']

    try:
        # 1. Work out hours and unpaid balances first (student names come from the master template)
        from ..services.tutoring.drive_sheets_api import get_student_names_from_sheet
        students = get_student_names_from_sheet(creds)
        hours_by_student = calculate_tutoring_hours(creds, start_date, end_date, sheet_student_names=students)
        prev_balances = fetch_previous_balances(creds, start_date, end_date)

        # Nothing owed by anyone: don't create a sheet or send email.
        # (If no names could be read we can't tell, so carry on and generate.)
        def amount_for(amounts, full_name):
            return amounts.get(full_name, amounts.get(full_name.split()[0].capitalize(), 0)) or 0

        if students and not any(
            amount_for(hours_by_student, n) > 0 or amount_for(prev_balances, n) > 0 for n in students
        ):
            return reply({
                "status": "no_balance",
                "message": f"No balance for {start_date} - {end_date}. No sheet generated.",
                "start_date": start_date,
                "end_date": end_date,
                "total_balance": "$0.00",
                "send_email": send_email,
                "email_status": "skipped",
                "email_error": None
            }, 200)

        # 2. Copy Template
        copy_res = copy_template_sheet(creds, start_date, end_date)
        if copy_res.get("status") == "already_approved" or copy_res.get("already_approved"):
            year_folder_id = copy_res.get('year_folder_id')
            year_folder_url = f"https://drive.google.com/drive/folders/{year_folder_id}" if year_folder_id else None
            pay_folder_url = f"https://drive.google.com/drive/folders/{config.PAY_PARENT_FOLDER_ID}" if config.PAY_PARENT_FOLDER_ID else None
            return reply({
                "status": "skipped",
                "already_approved": True,
                "message": copy_res.get("message", f"An approved sheet already exists for {start_date} - {end_date}. Calculation skipped."),
                "sheet_id": copy_res.get("sheet_id"),
                "sheet_url": copy_res.get("sheet_url"),
                "sheet_title": copy_res.get("title"),
                "start_date": start_date,
                "end_date": end_date,
                "year_folder_id": year_folder_id,
                "year_folder_url": year_folder_url,
                "pay_parent_folder_url": pay_folder_url,
                "send_email": send_email,
                "email_status": "skipped",
                "email_error": None
            }, 200)

        sheet_id = copy_res['sheet_id']
        sheet_url = copy_res['sheet_url']
        year_folder_id = copy_res.get('year_folder_id')

        # 3. Update Sheet with Hours and Balances
        update_res = update_sheet_hours_and_balances(creds, sheet_id, hours_by_student, prev_balances)

        # 4. Send Notification Email (if enabled)
        if send_email:
            if not year_folder_id:
                sheet_meta = get_sheet_details(creds, sheet_id)
                year_folder_id = sheet_meta.get('parents', [''])[0]

            email_res = send_calculation_email(
                creds=creds,
                sheet_id=sheet_id,
                sheet_url=sheet_url,
                year_folder_id=year_folder_id,
                start_date_str=start_date,
                end_date_str=end_date,
                updated_students=update_res.get('updated_students'),
                total_balance=update_res.get('total_balance')
            )
        else:
            email_res = {
                "status": "skipped",
                "message": "Email sending skipped via send_email=false parameter."
            }

        year_folder_url = f"https://drive.google.com/drive/folders/{year_folder_id}" if year_folder_id else None
        pay_folder_url = f"https://drive.google.com/drive/folders/{config.PAY_PARENT_FOLDER_ID}" if config.PAY_PARENT_FOLDER_ID else None

        return reply({
            "status": "success",
            "message": f"Successfully calculated tutoring billing for {start_date} - {end_date}." + (" Email notification sent." if send_email and email_res.get('status') in ('sent', 'success') else (" Email skipped." if not send_email else "")),
            "sheet_id": sheet_id,
            "sheet_url": sheet_url,
            "sheet_title": copy_res.get('title'),
            "start_date": start_date,
            "end_date": end_date,
            "total_balance": update_res.get('total_balance', '$0.00'),
            "updated_students": update_res.get('updated_students', []),
            "students_count": len(update_res.get('updated_students', [])),
            "hours_breakdown": hours_by_student,
            "year_folder_id": year_folder_id,
            "year_folder_url": year_folder_url,
            "pay_parent_folder_url": pay_folder_url,
            "send_email": send_email,
            "email_status": email_res.get('status'),
            "email_id": email_res.get('email_id'),
            "email_error": email_res.get('message') if email_res.get('status') == 'error' else None
        }, 200)

    except Exception as e:
        return reply({"status": "error", "message": str(e)}, 500)


@router.post("/run-send-texts")
@router.post("/send-texts")
def send_texts_route(request: Request, req_data: dict = Depends(json_body)):
    """
    Dispatches SMS payment reminders via Twilio:
    1. Locates current week's sheet in Google Drive (if not supplied via sheet_id).
    2. SAFEGUARD: Aborts if sheet title still contains 'CALCULATED'.
    3. If approved, sends SMS to students with Total Balance > 0 and blank status.
    4. Updates spreadsheet status column to 'Need to Pay'.
    5. Returns audit summary, direct sheet URL, and recent text logs.
    """
    creds, denied = require_google_creds(request)
    if denied:
        return denied

    sheet_id = request.query_params.get('sheet_id') or req_data.get('sheet_id')

    try:
        # If sheet_id is not explicitly provided, auto-locate current week's sheet
        if not sheet_id:
            dates = calculate_billing_dates()
            sheet_files = find_current_week_sheets(creds, dates['start_date'], dates['end_date'])
            if not sheet_files:
                return reply({
                    "status": "error",
                    "message": f"No Google Sheet found for the current billing week ({dates['start_date']} - {dates['end_date']}). Please run calculations first."
                }, 404)
            if len(sheet_files) > 1:
                names_str = ", ".join(f"'{f.get('name')}'" for f in sheet_files)
                return reply({
                    "status": "error",
                    "has_multiple_sheets": True,
                    "message": f"Multiple Google Sheets ({len(sheet_files)}) found for billing week {dates['start_date']} - {dates['end_date']} ({names_str}). SMS sending is disabled until duplicate sheets are resolved in Google Drive.",
                    "files": sheet_files
                }, 400)
            sheet_id = sheet_files[0]['id']

        pending_data = get_pending_text_recipients(creds, sheet_id)
        sheet_title = pending_data.get('title', 'Google Sheet')
        sheet_url = f"https://docs.google.com/spreadsheets/d/{sheet_id}/edit"

        # Stop if sheet title contains CALCULATED (Safety Gate)
        if pending_data.get('is_pending_review'):
            return reply({
                "status": "skipped",
                "is_pending_review": True,
                "message": pending_data.get('message', "Sheet title contains 'CALCULATED'. SMS sending aborted until human review is complete."),
                "sheet_id": sheet_id,
                "sheet_title": sheet_title,
                "sheet_url": sheet_url
            }, 200)

        recipients = pending_data.get('recipients', [])
        if not recipients:
            logs = read_text_logs()
            return reply({
                "status": "success",
                "is_pending_review": False,
                "message": "No pending text recipients found (all students either paid, already notified, or zero balance).",
                "sent_count": 0,
                "results": [],
                "sheet_id": sheet_id,
                "sheet_title": sheet_title,
                "sheet_url": sheet_url,
                "recent_logs": logs
            }, 200)

        sms_results = []
        for recipient in recipients:
            res = send_sms(
                to_phone=recipient['phone'],
                message_body=recipient['text'],
                student_name=recipient['student']
            )
            sms_results.append(res)

        # Convert statuses to Need to Pay
        update_sheet_pay_status(creds, sheet_id)
        logs = read_text_logs()

        return reply({
            "status": "success",
            "is_pending_review": False,
            "message": f"Successfully processed {len(sms_results)} text message reminder{'s' if len(sms_results) != 1 else ''}.",
            "sent_count": len(sms_results),
            "results": sms_results,
            "sheet_id": sheet_id,
            "sheet_title": sheet_title,
            "sheet_url": sheet_url,
            "recent_logs": logs
        }, 200)

    except Exception as e:
        return reply({"status": "error", "message": str(e)}, 500)


@router.get("/dates")
def get_dates():
    dates = calculate_billing_dates()
    return reply(dates)


@router.post("/copy-template")
def copy_template(request: Request, req_data: dict = Depends(json_body)):
    creds, denied = require_google_creds(request)
    if denied:
        return denied

    start_date = request.query_params.get('start_date') or req_data.get('start_date')
    end_date = request.query_params.get('end_date') or req_data.get('end_date')

    if not start_date or not end_date:
        calc_dates = calculate_billing_dates()
        start_date = start_date or calc_dates['start_date']
        end_date = end_date or calc_dates['end_date']

    try:
        res = copy_template_sheet(creds, start_date, end_date)
        return reply(res)
    except Exception as e:
        return reply({"status": "error", "message": str(e)}, 500)


@router.get("/calc-hours")
def calc_hours(request: Request):
    creds, denied = require_google_creds(request)
    if denied:
        return denied

    start_date = request.query_params.get('start_date')
    end_date = request.query_params.get('end_date')

    if not start_date or not end_date:
        calc_dates = calculate_billing_dates()
        start_date = start_date or calc_dates['start_date']
        end_date = end_date or calc_dates['end_date']

    try:
        hours = calculate_tutoring_hours(creds, start_date, end_date)
        return reply(hours)
    except Exception as e:
        return reply({"status": "error", "message": str(e)}, 500)


@router.get("/previous-balances")
def previous_balances(request: Request):
    creds, denied = require_google_creds(request)
    if denied:
        return denied

    start_date = request.query_params.get('start_date')
    end_date = request.query_params.get('end_date')

    if not start_date:
        calc_dates = calculate_billing_dates()
        start_date = calc_dates['start_date']
        end_date = calc_dates['end_date']

    try:
        balances = fetch_previous_balances(creds, start_date, end_date)
        return reply(balances)
    except Exception as e:
        return reply({"status": "error", "message": str(e)}, 500)


@router.post("/update-sheet")
def update_sheet(request: Request, req_data: dict = Depends(json_body)):
    creds, denied = require_google_creds(request)
    if denied:
        return denied

    sheet_id = request.query_params.get('sheet_id') or req_data.get('sheet_id')
    action = request.query_params.get('action') or req_data.get('action')

    if not sheet_id or not action:
        return reply({"status": "error", "message": "Parameters 'sheet_id' and 'action' are required."}, 400)

    if action == "update_hours":
        try:
            start_date = request.query_params.get('start_date') or req_data.get('start_date')
            end_date = request.query_params.get('end_date') or req_data.get('end_date')

            if not start_date or not end_date:
                from ..services.tutoring.drive_sheets_api import get_sheets_service
                sheets_svc = get_sheets_service(creds)
                dates_res = sheets_svc.spreadsheets().values().get(
                    spreadsheetId=sheet_id,
                    range='C1:D1'
                ).execute().get('values', [[]])
                if dates_res and len(dates_res[0]) >= 2:
                    start_date = dates_res[0][0]
                    end_date = dates_res[0][1]

            if not start_date or not end_date:
                calc_dates = calculate_billing_dates()
                start_date = calc_dates['start_date']
                end_date = calc_dates['end_date']

            hours_by_student = calculate_tutoring_hours(creds, start_date, end_date)
            prev_balances = fetch_previous_balances(creds, start_date, end_date)

            res = update_sheet_hours_and_balances(creds, sheet_id, hours_by_student, prev_balances)

            send_email_raw = request.query_params.get('send_email') if 'send_email' in request.query_params else req_data.get('send_email', True)
            if isinstance(send_email_raw, str):
                send_email = send_email_raw.strip().lower() not in ('false', '0', 'no', 'none', 'off')
            else:
                send_email = bool(send_email_raw)

            if send_email:
                sheet_meta = get_sheet_details(creds, sheet_id)
                year_folder_id = sheet_meta.get('parents', [''])[0]
                send_calculation_email(
                    creds=creds,
                    sheet_id=sheet_id,
                    sheet_url=res.get('sheet_url'),
                    year_folder_id=year_folder_id,
                    start_date_str=start_date,
                    end_date_str=end_date,
                    updated_students=res.get('updated_students'),
                    total_balance=res.get('total_balance')
                )

            res["action"] = "update_hours"
            res["send_email"] = send_email
            return reply(res)

        except Exception as e:
            return reply({"status": "error", "message": str(e)}, 500)

    elif action == "update_pay_status":
        try:
            res = update_sheet_pay_status(creds, sheet_id)
            res["action"] = "update_pay_status"
            return reply(res)
        except Exception as e:
            return reply({"status": "error", "message": str(e)}, 500)
    else:
        return reply({"status": "error", "message": f"Unknown action: '{action}'. Must be 'update_hours' or 'update_pay_status'."}, 400)


@router.get("/text-logs")
def get_text_logs_route():
    return PlainTextResponse(read_text_logs())

