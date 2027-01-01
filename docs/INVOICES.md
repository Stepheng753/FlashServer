# Invoices

Code: `backend/app/routers/invoices.py`, `backend/app/services/invoices/` (`db.py`, `pdf.py`, `mailer.py`, `richtext.py`, `calendar_hours.py`), `frontend/src/pages/invoices/` and `frontend/src/pages/preview/`. The page has four tabs (Invoice History, Presets & Recurring, Clients & Senders, Calc Hours) plus the builder; `/invoices/<id>/preview` is the print view.

## 1. Invoice lifecycle

1. **Create** (`create_invoice`): the invoice number is generated when omitted, and the sender falls back to the first sender (the default sorts first). Line items without a description are skipped. A line amount is `quantity * unit_price`. `discount_amount` is subtracted from the subtotal, then `tax_rate` (a percentage, never negative) is applied to the discounted amount to give `total_amount`. Sender and client details are copied into `*_snapshot` columns so old invoices never change when a profile is edited.
2. **Number**: `generate_next_invoice_number()` returns `INV-<year>-NNN`, one higher than the largest sequence already used this year.
3. **Status**: `draft`, `sent`, `paid`, `overdue`, `void`, changed with `PATCH /api/invoices/<id>/status`.
4. **Duplicate**: copies an invoice into a new `draft` with the next number.
5. **Render**: `GET /api/invoices/<id>/pdf` streams the PDF from memory. Nothing is written to disk. Only `paid` invoices show their status in the PDF header.
6. **Delete**: removes the invoice and its line items (cascade).

`GET /api/invoices/summary` reports `total_invoiced`, `outstanding`, `paid` and `total_clients`, using the same filters as the list endpoint (`status`, `client_id`, `sender_id`, `search`, `start_date`, `end_date`).

---

## Emailing

The Send window emails the PDF through Gmail and marks a draft invoice as `sent`. **Save as draft** puts the same email in Gmail drafts instead, to schedule or send from Gmail. It does not change the invoice status, since the app cannot tell when Gmail sends it. Drafts need the `gmail.compose` scope: re-authorize once at `/api/tutoring/oauth/login`.

---

## 2. Profiles and presets

* **Senders** hold the "from" details, payment instructions and default notes. One is marked as the default (`POST /api/invoices/senders/<id>/default`), and the default is the fallback sender for new and recurring invoices.
* **Clients** hold the "bill to" details.
* **Presets** belong to a client. They store line items (`items_json`), due-days offset, discount, tax rate, payment instructions and notes, and may be marked recurring. See [Recurring invoices](#recurring-invoices).
* Phone numbers are normalized to `+1 (XXX) XXX-XXXX` by `format_phone()` in `db.py` and `pdf.py`.

---

## 3. Database

SQLite WAL at `backend/data/invoices.db`, foreign keys on. Tables: `sender_profiles`, `clients`, `client_presets`, `invoices`, `invoice_items`. `init_db()` creates tables and applies column migrations on startup.

---

## Recurring invoices

### 1. Schedule types

`recurrence_day` and `recurrence_start_date` are interpreted per `recurrence_type`:

| Type | `recurrence_day` | Due on |
| :--- | :--- | :--- |
| `monthly` | Day of month (1-31) | That day. Short months clamp, so day 31 runs on the 28th, 29th or 30th. |
| `weekly` | Weekday, `0` = Monday ... `6` = Sunday | Every matching weekday. |
| `biweekly` | Weekday, as above | Every other matching weekday, counted from the first matching weekday on or after `recurrence_start_date`. Without a start date, every matching weekday. |

If `recurrence_start_date` is set, nothing is generated before it.

---

### 2. What a run does

For the target date (`?date=YYYY-MM-DD`, default today in `America/Los_Angeles`; a bad date falls back to today):

1. Load every preset with `is_recurring = 1`.
2. Skip presets whose `last_generated_date` equals the target date. This makes repeated calls on the same day safe.
3. Skip presets that are not due, or whose client no longer exists.
4. Pick the preset's sender, or the first sender if that one is gone.
5. Create an invoice: next sequential number, `issue_date` = target date, `due_date` = target date + `default_due_days` (14 if unset), status always `draft`, items, discount, tax, payment instructions and notes from the preset.
6. Set `last_generated_date` on the preset.

Response:

```json
{
  "success": true,
  "date": "2026-10-01",
  "active_recurring_presets": 3,
  "created_count": 1,
  "invoices": [ { "id": 12, "invoice_number": "INV-2026-012", "client_name": "Acme", "status": "draft" } ]
}
```

Both `GET` and `POST` are accepted on the route.

Generated invoices remember their preset, so the send window is pre-filled from its saved email fields. Recurring invoices are always created as drafts and are never emailed automatically.

---

### 3. Cron

`scripts/cron.sh recurring-invoices` runs daily (crontab lines in [SETUP.md](SETUP.md#crontab)). To dry-run a past date, call `POST /api/invoices/recurring/run?date=2026-10-01` from `/api/docs` while signed in. This really creates invoices, so delete them afterwards if it was only a test.

A missed day is not made up later. If the cron job did not run on a preset's due date, call the endpoint with that date manually.

---

### Calendar-linked quantities

A preset line item may carry `hours_calendar` (a name from `HOURS_CALENDARS`, or `__all__`). When the invoice is generated, `attach_calendar_hours(items, hours_range, today=<run date>)` replaces that line's `quantity` with the calendar's busy hours. `hours_range` is stored on the preset (`last_month` by default; also `last_week`, `month`, `week`) and is measured from the run date, so a run on the 1st with `last_month` bills the month that just ended. If Google cannot be read, the saved quantity is kept and a warning is logged.
