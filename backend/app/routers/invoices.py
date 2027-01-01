"""Invoice generator endpoints."""
from urllib.parse import quote

from fastapi import APIRouter, Depends, Request
from fastapi.responses import Response

from ..deps import any_body, is_json, json_body
from ..responses import reply
from ..services.invoices.db import (
    get_senders,
    get_sender_by_id,
    add_sender,
    update_sender,
    set_default_sender,
    delete_sender,
    get_clients,
    get_client_by_id,
    add_client,
    update_client,
    delete_client,
    get_all_presets,
    get_preset_by_id,
    get_presets_by_client,
    add_preset,
    update_preset,
    delete_preset,
    generate_next_invoice_number,
    get_invoices,
    get_invoice_by_id,
    create_invoice,
    update_invoice,
    update_invoice_status,
    duplicate_invoice,
    delete_invoice,
    get_invoices_summary,
    process_recurring_invoices,
    get_recurring_presets,
    get_email_preset_for_invoice
)
from ..services.invoices.pdf import generate_invoice_pdf
from ..services.invoices.richtext import to_html
from ..services.invoices.mailer import build_draft, send_invoice_email, save_invoice_draft, pdf_filename, EmailAuthError
from ..services.invoices.calendar_hours import calculate_hours, list_calendars, load_calendar_sources, CalendarAuthError, RANGE_KEYS

router = APIRouter(prefix="/api/invoices", tags=["Invoices"])


def _attachment(filename: str) -> str:
    """Content-Disposition with an ASCII fallback for non-ASCII client names."""
    ascii_name = filename.encode("ascii", "ignore").decode().replace('"', "")
    header = f'attachment; filename="{ascii_name}"'
    if ascii_name != filename:
        header += f"; filename*=UTF-8''{quote(filename)}"
    return header


def _email_fields(data):
    """Saved email draft fields from a preset payload."""
    fields = {k: data.get(k, "") for k in ("email_to", "email_cc", "email_subject")}
    fields["email_message"] = to_html(data.get("email_message", ""))
    return fields


@router.get("/summary")
def api_get_summary(request: Request):
    """Returns aggregated metrics for the dashboard summary cards with optional filters."""
    status = request.query_params.get("status")
    client_id = request.query_params.get("client_id")
    sender_id = request.query_params.get("sender_id")
    search = request.query_params.get("search")
    start_date = request.query_params.get("start_date")
    end_date = request.query_params.get("end_date")

    summary = get_invoices_summary(
        status=status,
        client_id=client_id,
        sender_id=sender_id,
        search=search,
        start_date=start_date,
        end_date=end_date
    )
    return reply(summary)


@router.get("/next-number")
def api_get_next_number():
    """Returns the next auto-incremented invoice number for the current year."""
    next_num = generate_next_invoice_number()
    return reply({"next_number": next_num})


@router.get("/hours")
def api_get_hours(request: Request):
    """Sums busy-event hours per configured calendar for a range (week|month|last_month|year|custom)."""
    range_key = request.query_params.get("range", "month")
    if range_key not in RANGE_KEYS:
        return reply({"error": f"range must be one of {', '.join(RANGE_KEYS)}"}, 400)
    try:
        result = calculate_hours(range_key, request.query_params.get("start"), request.query_params.get("end"))
    except ValueError as e:
        return reply({"error": str(e)}, 400)
    except CalendarAuthError as e:
        return reply({"error": str(e)}, 401)
    return reply(result)


@router.get("/hours/sources")
def api_hours_sources():
    """Names of the calendars configured in HOURS_CALENDARS, for line-item quantity linking."""
    return reply([s["name"] for s in load_calendar_sources()])


@router.get("/hours/calendars")
def api_list_hours_calendars():
    """Lists calendars visible to the main Google account, to copy IDs into HOURS_CALENDARS."""
    try:
        return reply(list_calendars())
    except CalendarAuthError as e:
        return reply({"error": str(e)}, 401)


@router.get("/senders")
def api_get_senders():
    """Lists all sender profiles (companies / business entities)."""
    return reply(get_senders())


@router.get("/senders/{sender_id:int}")
def api_get_sender(sender_id: int):
    """Retrieves a single sender profile."""
    sender = get_sender_by_id(sender_id)
    if not sender:
        return reply({"error": "Sender profile not found"}, 404)
    return reply(sender)


@router.post("/senders")
def api_add_sender(data: dict = Depends(any_body)):
    """Creates a new sender profile."""
    name = (data.get("name") or "").strip()
    if not name:
        return reply({"error": "Sender name is required"}, 400)

    new_id = add_sender(
        name=name,
        email=data.get("email", ""),
        phone=data.get("phone", ""),
        address=data.get("address", ""),
        website=data.get("website", ""),
        payment_instructions=data.get("payment_instructions", ""),
        default_notes=data.get("default_notes", ""),
        is_default=1 if data.get("is_default") else 0,
        email_signature=to_html(data.get("email_signature", ""))
    )
    return reply({"success": True, "sender_id": new_id}, 201)


@router.put("/senders/{sender_id:int}")
def api_update_sender(sender_id: int, data: dict = Depends(any_body)):
    """Updates an existing sender profile."""
    name = (data.get("name") or "").strip()
    if not name:
        return reply({"error": "Sender name is required"}, 400)

    success = update_sender(
        sender_id=sender_id,
        name=name,
        email=data.get("email", ""),
        phone=data.get("phone", ""),
        address=data.get("address", ""),
        website=data.get("website", ""),
        payment_instructions=data.get("payment_instructions", ""),
        default_notes=data.get("default_notes", ""),
        is_default=1 if data.get("is_default") else 0,
        email_signature=to_html(data.get("email_signature", ""))
    )
    if not success:
        return reply({"error": "Sender profile not found"}, 404)
    return reply({"success": True})


@router.patch("/senders/{sender_id:int}/default")
def api_set_default_sender(sender_id: int):
    """Sets the designated sender profile as default."""
    success = set_default_sender(sender_id)
    if not success:
        return reply({"error": "Sender profile not found"}, 404)
    return reply({"success": True})


@router.delete("/senders/{sender_id:int}")
def api_delete_sender(sender_id: int):
    """Deletes a sender profile."""
    success = delete_sender(sender_id)
    if not success:
        return reply({"error": "Sender profile not found"}, 404)
    return reply({"success": True})


@router.get("/clients")
def api_get_clients():
    """Lists all saved clients."""
    return reply(get_clients())


@router.get("/clients/{client_id:int}")
def api_get_client(client_id: int):
    """Retrieves a single client."""
    client = get_client_by_id(client_id)
    if not client:
        return reply({"error": "Client not found"}, 404)
    return reply(client)


@router.post("/clients")
def api_add_client(data: dict = Depends(any_body)):
    """Creates a new client."""
    name = (data.get("name") or "").strip()
    if not name:
        return reply({"error": "Client name is required"}, 400)

    new_id = add_client(
        name=name,
        email=data.get("email", ""),
        phone=data.get("phone", ""),
        address=data.get("address", ""),
        notes=data.get("notes", "")
    )
    return reply({"success": True, "client_id": new_id}, 201)


@router.put("/clients/{client_id:int}")
def api_update_client(client_id: int, data: dict = Depends(any_body)):
    """Updates an existing client."""
    name = (data.get("name") or "").strip()
    if not name:
        return reply({"error": "Client name is required"}, 400)

    success = update_client(
        client_id=client_id,
        name=name,
        email=data.get("email", ""),
        phone=data.get("phone", ""),
        address=data.get("address", ""),
        notes=data.get("notes", "")
    )
    if not success:
        return reply({"error": "Client not found"}, 404)
    return reply({"success": True})


@router.delete("/clients/{client_id:int}")
def api_delete_client(client_id: int):
    """Deletes a client and cascades to their presets."""
    success = delete_client(client_id)
    if not success:
        return reply({"error": "Client not found"}, 404)
    return reply({"success": True})


@router.get("/presets")
def api_get_all_presets():
    """Lists all presets across all clients."""
    return reply(get_all_presets())


@router.get("/presets/detail/{preset_id:int}")
def api_get_preset_detail(preset_id: int):
    """Returns a single preset by ID."""
    p = get_preset_by_id(preset_id)
    if not p:
        return reply({"error": "Preset not found"}, 404)
    return reply(p)


@router.get("/presets/{client_id:int}")
def api_get_client_presets(client_id: int):
    """Lists reusable recurring invoice presets for a given client."""
    return reply(get_presets_by_client(client_id))


def _attachment(filename: str) -> str:
    """Content-Disposition with an ASCII fallback for non-ASCII client names."""
    ascii_name = filename.encode("ascii", "ignore").decode().replace('"', "")
    header = f'attachment; filename="{ascii_name}"'
    if ascii_name != filename:
        header += f"; filename*=UTF-8''{quote(filename)}"
    return header


@router.post("/presets")
def api_add_preset(data: dict = Depends(any_body)):
    """Saves a recurring preset for a client."""
    client_id = data.get("client_id")
    preset_name = (data.get("preset_name") or "").strip()

    if not client_id or not preset_name:
        return reply({"error": "client_id and preset_name are required"}, 400)

    new_id = add_preset(
        client_id=client_id,
        preset_name=preset_name,
        default_due_days=data.get("default_due_days", 14),
        items=data.get("items", []),
        notes=data.get("notes", ""),
        discount_amount=data.get("discount_amount", 0.0),
        tax_rate=data.get("tax_rate", 0.0),
        payment_instructions=data.get("payment_instructions", ""),
        is_recurring=1 if data.get("is_recurring") else 0,
        recurrence_type=data.get("recurrence_type", "monthly"),
        recurrence_day=data.get("recurrence_day", 1),
        recurrence_start_date=data.get("recurrence_start_date", ""),
        sender_id=data.get("sender_id"),
        auto_status="draft",
        hours_range=data.get("hours_range") or "last_month",
        **_email_fields(data)
    )
    return reply({"success": True, "preset_id": new_id}, 201)


@router.put("/presets/{preset_id:int}")
def api_update_preset(preset_id: int, data: dict = Depends(any_body)):
    """Updates an existing preset including line items and recurrence settings."""
    preset_name = (data.get("preset_name") or "").strip()
    if not preset_name:
        return reply({"error": "preset_name is required"}, 400)

    success = update_preset(
        preset_id=preset_id,
        preset_name=preset_name,
        default_due_days=data.get("default_due_days", 14),
        items=data.get("items", []),
        notes=data.get("notes", ""),
        discount_amount=data.get("discount_amount", 0.0),
        tax_rate=data.get("tax_rate", 0.0),
        payment_instructions=data.get("payment_instructions", ""),
        is_recurring=1 if data.get("is_recurring") else 0,
        recurrence_type=data.get("recurrence_type", "monthly"),
        recurrence_day=data.get("recurrence_day", 1),
        recurrence_start_date=data.get("recurrence_start_date", ""),
        sender_id=data.get("sender_id"),
        auto_status="draft",
        hours_range=data.get("hours_range") or "last_month",
        **_email_fields(data)
    )
    if not success:
        return reply({"error": "Preset not found"}, 404)
    return reply({"success": True})


@router.delete("/presets/{preset_id:int}")
def api_delete_preset(preset_id: int):
    """Deletes a preset."""
    success = delete_preset(preset_id)
    if not success:
        return reply({"error": "Preset not found"}, 404)
    return reply({"success": True})


@router.get("/recurring/run")
@router.post("/recurring/run")
def api_run_recurring(request: Request, data: dict = Depends(json_body)):
    """
    Endpoint triggered by daily cron job to evaluate recurring invoice presets
    and generate invoices whose recurrence rule matches the target date.
    Accepts optional ?date=YYYY-MM-DD query parameter or JSON body for manual triggers / testing.
    """
    target_date = request.query_params.get("date")
    if not target_date:
        target_date = data.get("date")

    result = process_recurring_invoices(target_date=target_date)
    return reply(result)


@router.get("/recurring")
def api_get_recurring_presets():
    """Lists all active recurring invoice presets."""
    presets = get_recurring_presets()
    return reply(presets)


@router.get("")
def api_get_invoices(request: Request):
    """
    Lists past invoices with optional search, status filtering, client, sender,
    and date range filters.
    """
    status = request.query_params.get("status")
    client_id = request.query_params.get("client_id")
    sender_id = request.query_params.get("sender_id")
    search = request.query_params.get("search")
    start_date = request.query_params.get("start_date")
    end_date = request.query_params.get("end_date")
    sort_by = request.query_params.get("sort_by", "issue_date")
    sort_order = request.query_params.get("sort_order", "desc")

    invoices = get_invoices(
        status=status,
        client_id=client_id,
        sender_id=sender_id,
        search=search,
        start_date=start_date,
        end_date=end_date,
        sort_by=sort_by,
        sort_order=sort_order
    )
    return reply(invoices)


@router.get("/{invoice_id:int}")
def api_get_invoice(invoice_id: int):
    """Retrieves full invoice details with line items and historical snapshots."""
    invoice = get_invoice_by_id(invoice_id)
    if not invoice:
        return reply({"error": "Invoice not found"}, 404)
    return reply(invoice)


@router.post("")
def api_create_invoice(data: dict = Depends(any_body)):
    """Creates a new invoice and line items."""
    try:
        new_id = create_invoice(data)
        created = get_invoice_by_id(new_id)
        return reply({
            "success": True,
            "invoice_id": new_id,
            "invoice_number": created.get("invoice_number") if created else None
        }, 201)
    except Exception as e:
        return reply({"error": str(e)}, 400)


@router.put("/{invoice_id:int}")
def api_update_invoice(invoice_id: int, data: dict = Depends(any_body)):
    """Updates an invoice and replaces its line items."""
    try:
        success = update_invoice(invoice_id, data)
        if not success:
            return reply({"error": "Invoice not found"}, 404)
        return reply({"success": True})
    except Exception as e:
        return reply({"error": str(e)}, 400)


@router.patch("/{invoice_id:int}/status")
def api_update_invoice_status(invoice_id: int, data: dict = Depends(any_body)):
    """Updates invoice status (draft, sent, paid, overdue, void)."""
    status = data.get("status")
    if not status:
        return reply({"error": "status is required"}, 400)

    success = update_invoice_status(invoice_id, status)
    if not success:
        return reply({"error": "Invalid status or invoice not found"}, 400)
    return reply({"success": True})


@router.post("/{invoice_id:int}/duplicate")
def api_duplicate_invoice(invoice_id: int):
    """Clones an invoice into a fresh draft with today's date and next invoice #."""
    new_id = duplicate_invoice(invoice_id)
    if not new_id:
        return reply({"error": "Invoice not found"}, 404)
    created = get_invoice_by_id(new_id)
    return reply({
        "success": True,
        "invoice_id": new_id,
        "invoice_number": created.get("invoice_number") if created else None
    }, 201)


@router.delete("/{invoice_id:int}")
def api_delete_invoice(invoice_id: int):
    """Permanently deletes an invoice record and its items."""
    success = delete_invoice(invoice_id)
    if not success:
        return reply({"error": "Invoice not found"}, 404)
    return reply({"success": True})


@router.get("/{invoice_id:int}/pdf")
def api_download_pdf(invoice_id: int):
    """
    Renders pure-Python ReportLab vector PDF in-memory and streams it as a file download.
    No PDF is written to disk or stored.
    """
    invoice = get_invoice_by_id(invoice_id)
    if not invoice:
        return reply({"error": "Invoice not found."}, 404)

    return Response(
        generate_invoice_pdf(invoice).getvalue(),
        media_type="application/pdf",
        headers={"Content-Disposition": _attachment(pdf_filename(invoice))},
    )


@router.get("/{invoice_id:int}/email")
def api_get_email_draft(invoice_id: int):
    """Returns the pre-filled email draft for an invoice."""
    invoice = get_invoice_by_id(invoice_id)
    if not invoice:
        return reply({"error": "Invoice not found"}, 404)
    client = get_client_by_id(invoice["client_id"]) if invoice.get("client_id") else None
    invoice["current_client_email"] = client.get("email") if client else ""
    sender = get_sender_by_id(invoice["sender_id"]) if invoice.get("sender_id") else None
    invoice["email_signature"] = sender.get("email_signature") if sender else ""
    return reply(build_draft(invoice, get_email_preset_for_invoice(invoice)))


@router.post("/{invoice_id:int}/email")
def api_send_email(request: Request, invoice_id: int, data: dict = Depends(json_body)):
    """Emails the invoice PDF and marks a draft invoice as sent."""
    # JSON content type only: a cross-site HTML form cannot send it without a CORS preflight
    if not is_json(request):
        return reply({"error": "Content-Type must be application/json"}, 415)
    invoice = get_invoice_by_id(invoice_id)
    if not invoice:
        return reply({"error": "Invoice not found"}, 404)

    # The attached PDF should not read as a draft of something already sent
    was_draft = invoice.get("status") == "draft"
    if was_draft:
        invoice["status"] = "sent"

    try:
        message_id = send_invoice_email(
            invoice,
            to=data.get("to", ""),
            cc=data.get("cc", ""),
            subject=data.get("subject", ""),
            message=data.get("message", "")
        )
    except ValueError as e:
        return reply({"error": str(e)}, 400)
    except EmailAuthError as e:
        # Not 401: that would make the browser think the site login failed
        return reply({"error": str(e)}, 503)
    except Exception as e:
        print(f"Error sending invoice email: {e}")
        return reply({"error": f"Email was not sent: {e}"}, 502)

    if was_draft:
        update_invoice_status(invoice_id, "sent")
    return reply({"success": True, "message_id": message_id})



@router.post("/{invoice_id:int}/email/draft")
def api_save_email_draft(request: Request, invoice_id: int, data: dict = Depends(json_body)):
    """Saves the invoice email to Gmail drafts, to send or schedule from Gmail. The status is unchanged."""
    if not is_json(request):
        return reply({"error": "Content-Type must be application/json"}, 415)
    invoice = get_invoice_by_id(invoice_id)
    if not invoice:
        return reply({"error": "Invoice not found"}, 404)

    try:
        draft_id = save_invoice_draft(invoice, **{k: data.get(k, "") for k in ("to", "cc", "subject", "message")})
    except ValueError as e:
        return reply({"error": str(e)}, 400)
    except EmailAuthError as e:
        return reply({"error": str(e)}, 503)
    except Exception as e:
        print(f"Error saving invoice email draft: {e}")
        return reply({"error": f"Draft was not saved: {e}"}, 502)
    return reply({"success": True, "draft_id": draft_id})
