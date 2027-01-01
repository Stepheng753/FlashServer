# Tutoring billing

Code: `backend/app/routers/tutoring.py`, `backend/app/services/tutoring/`, `frontend/src/pages/tutoring/`. The dashboard is at `/tutoring`; scheduled runs are in [SETUP.md](SETUP.md#crontab).

### 1. Weekly Billing Lifecycle Overview

Crossroads Tutoring operates on a weekly billing cycle running from Monday to Sunday:

```
[Monday Morning 04:00 AM]
          │
          ▼
[1. Calculate Billing Dates (/api/tutoring/dates)]
  start_date (Previous Monday) ➔ end_date (Following Sunday)
          │
          ▼
[2. Copy Template Sheet (/api/tutoring/copy-template)]
  Copies master "Student Pay" into target Year Folder
  Renames to "MM.DD.YY - MM.DD.YY CALCULATED"
          │
          ▼
[3. Parse Calendar Hours (/api/tutoring/calc-hours)]
  Parses Google Calendar for default-colored events ending in "Tutoring"
  Consolidates hours by student first name
          │
          ▼
[4. Query Previous Unpaid Balances (/api/tutoring/previous-balances)]
  Inspects prior week's sheet for rows with status "Need to Pay"
          │
          ▼
[5. Update Sheet & Notify (/api/tutoring/update-sheet)]
  Populates Column D (Hours) and Column G (Remaining Balances)
  Sends email alert with spreadsheet link to Stephen Giang
```

---

### 2. Endpoints Technical Reference

#### 2.1. `GET /api/tutoring/dates`
* **Purpose**: Calculates the billing week date range.
* **Logic**: Computes the previous Monday date (if today is Monday, calculates the previous Monday 7 days prior) and the following Sunday in `MM.DD.YY` and ISO format.
* **Response**:
  ```json
  {
    "start_date": "08.31.26",
    "end_date": "09.06.26",
    "start_date_full": "2026-08-31",
    "end_date_full": "2026-09-06"
  }
  ```

#### 2.2. `POST /api/tutoring/copy-template`
* **Parameters** (JSON or query): `start_date`, `end_date` (optional; auto-computed if omitted).
* **Behavior**:
  1. Locates or creates a subfolder for the target year (e.g. `2026`) inside `PAY_PARENT_FOLDER_ID`. The year is the year of the pay period's **start date**, so a week starting Dec 28, 2026 is filed under `2026` even though it ends in January. The dashboard's "Year Folder" button follows the same rule.
  2. Copies the master `TEMPLATE_SHEET_ID`.
  3. Renames the copy to `MM.DD.YY - MM.DD.YY CALCULATED`.
  4. Sets cell `C1` to `start_date` and `D1` to `end_date`.
* **Response**:
  ```json
  {
    "status": "success",
    "sheet_id": "<sheet-id>",
    "sheet_url": "https://docs.google.com/spreadsheets/d/<sheet-id>/edit",
    "title": "08.31.26 - 09.06.26 CALCULATED",
    "year_folder_id": "<folder-id>"
  }
  ```

#### 2.3. `GET /api/tutoring/calc-hours`
* **Parameters**: `start_date`, `end_date`
* **Behavior**:
  1. Queries Google Calendar API for events between `start_date 00:00:00` and `end_date 23:59:59` PST.
  2. Filters events where the last word of the title is `"Tutoring"` and `colorId` is default / primary.
  3. Aggregates total duration by student first name.
* **Response**:
  ```json
  {
    "Elijah": 3.0,
    "Ellie": 4.5,
    "Amelie": 4.0,
    "Michael": 5.75,
    "Jack": 3.0
  }
  ```

#### 2.4. `GET /api/tutoring/previous-balances`
* **Parameters**: `start_date`, `end_date`
* **Behavior**:
  1. Locates the previous week's sheet (7 days prior to `start_date`).
  2. Scans student rows where `Student Status` (Column B) is `"Need to Pay"`.
  3. Returns a dictionary mapping student first names to their unpaid balance.

#### 2.5. `POST /api/tutoring/update-sheet`
* **Parameters**:
  * `sheet_id`: Google Sheet ID (required).
  * `action`: `"update_hours"` or `"update_pay_status"`.
* **Behavior (`update_hours`)**:
  1. Matches student names from Row 5 down.
  2. Writes calculated tutoring hours to Column D.
  3. Writes previous unpaid balances to Column G.
  4. Halts processing before the summary / subtotal row.
  5. Sends an email notification to `NOTIFICATION_EMAIL` containing the sheet link.

#### 2.6. `POST /api/tutoring/run-calc` (Orchestrator Endpoint)
* **Parameters**: `start_date`, `end_date` (optional, auto-calculated if omitted).
* **Behavior**:
  1. Automatically runs steps 2.1 through 2.5 in a single unified atomic workflow.
  2. Reads calendar hours and last week's unpaid balances. If both are zero for every student, returns `status: "no_balance"`: no sheet is created and no email is sent.
  3. Copies template into year folder titled `MM.DD.YY - MM.DD.YY CALCULATED` and updates spreadsheet cells.
  4. Sends email notification.
  5. Returns JSON response containing `sheet_id`, `sheet_url`, `sheet_title`, `total_balance`, and student list.
  6. Used by both the **Run Weekly Pay Calculation** web dashboard button and Monday morning automated crontab.


## Approval safeguard and text messages

### 1. The Human-in-the-Loop Safeguard Architecture

Automated billing should never charge clients or dispatch text messages without human verification. To prevent erroneous messages (e.g., miscategorized calendar entries, adjusted student rates, or in-person cash payments):

```
                                [4:00 AM Cron POST /api/tutoring/run-calc]
                                              │
                                              ▼
                             [Sheet Created in Google Drive]
                          "08.31.26 - 09.06.26 CALCULATED"
                                              │
                                              ▼
                             [Email Notification Sent to Stephen]
                             Contains spreadsheet link & metrics
                                              │
                                              ▼
                                   [Manual Human Review]
                            Stephen verifies hours and balances
                                              │
                           ┌──────────────────┴──────────────────┐
                           │                                     │
                    [Changes Needed?]                    [Verified Correct]
                           │                                     │
              Edit numbers directly in sheet          Rename sheet title:
                           │                     Remove " CALCULATED"
                           └──────────────────┬──────────────────┘
                                              │
                                              ▼
                             [12:00 PM Cron POST /api/tutoring/run-send-texts]
                                              │
                         ┌────────────────────┴────────────────────┐
                         ▼                                         ▼
            Title contains "CALCULATED"?                Title has NO "CALCULATED"?
                         │                                         │
                 [ABORT DISPATCH]                          [PROCEED WITH SMS]
         Returns "status": "skipped"                Sends Twilio SMS to parents
         Zero messages dispatched                   Sets Status to "Need to Pay"
```

---

### 2. The `CALCULATED` Safety Gate

#### 2.1. Generation Phase
When `POST /api/tutoring/run-calc` (or `POST /api/tutoring/copy-template`) creates a new spreadsheet, it appends the tag `CALCULATED` to the sheet title:
```
Title Format: MM.DD.YY - MM.DD.YY CALCULATED
Example:      08.31.26 - 09.06.26 CALCULATED
```

#### 2.2. Human Verification Checklist
Stephen receives an automated email at 4:00 AM with the sheet link (or reviews it via the `/tutoring` dashboard). Before noon, perform the following verification:
1. **Check Student Hours (Column D)**: Confirm tutoring calendar events matched actual sessions.
2. **Review Hourly Rates (Column C)**: Confirm rates are accurate for individual students.
3. **Verify Previous Balances (Column G)**: Confirm rollover balances from prior unpaid weeks.
4. **Approve the Sheet**:
   * Click on the spreadsheet title at the top-left of Google Sheets.
   * Delete ` CALCULATED` from the title so it becomes:
     `08.31.26 - 09.06.26`

#### 2.3. Safety Interception in Code
When `POST /api/tutoring/run-send-texts` executes, it evaluates `get_pending_text_recipients()`:

```python
## backend/app/services/tutoring/drive_sheets_api.py
if "CALCULATED" in sheet_title:
    return {
        "is_pending_review": True,
        "title": sheet_title,
        "message": "Sheet title contains 'CALCULATED'. SMS sending aborted until human review is complete.",
        "recipients": []
    }
```

If `CALCULATED` is present, the endpoint immediately returns `"status": "skipped"` with zero texts sent.

---

### 3. Twilio SMS Dispatch Rules

Once the sheet title is approved (i.e. `CALCULATED` is removed), `POST /api/tutoring/run-send-texts` parses student rows to identify eligible recipients.

#### 3.1. Recipient Eligibility Criteria
A student row receives an SMS if and only if **all** of the following conditions are met:
1. **Total Balance > $0.00** (Column H).
2. **Payment Status is empty** (Column B is NOT `"Paid"` and NOT `"Need to Pay"`).
3. **Valid Phone Number** is present in Column K (E.164 formatted or 10-digit US number).
4. **Name and message** are present (Columns C and L).

#### 3.2. Personalized Message Template
Each message is dynamically constructed with student-specific details:

```text
Hi [Parent/Student Name], this is Stephen Giang from Crossroads Tutoring.
Here is the invoice summary for [Student Name] for the week of [Start Date] - [End Date]:
- Hours: [Hours] hrs @ $[Rate]/hr = $[Subtotal]
- Previous Balance: $[PrevBalance]
- Total Due: $[Total]

Payment options:
Venmo: @Stephen-Giang (4 digits: 0753)
Zelle: stepheng753@gmail.com

Thank you!
```

#### 3.3. Post-Dispatch State Updates
Immediately following successful Twilio transmission:
1. **Spreadsheet Status Update**: Column B is updated from blank to `"Need to Pay"` for every student matching the rules in 3.1, whatever their hours.
2. **Timestamping**: Column L logs the transmission timestamp and Twilio Message SID.
3. **Local Audit Logging**: Details are written to `backend/data/logs/text_messages.log`.

---

### 4. Audit Logging & Verification

#### 4.1. Text Message Audit Log
All dispatched text messages are logged locally in `backend/data/logs/text_messages.log`:
```
[2026-09-07 12:00:15 PST] SENT to Elijah (+16195550143) | SID: SM892a4f... | Balance: $180.00
[2026-09-07 12:00:18 PST] SENT to Ellie (+16195550198) | SID: SM719b2c... | Balance: $270.00
```

#### 4.2. Querying Logs via API
View recent text logs directly via browser or curl:
* **Endpoint**: `GET /api/tutoring/text-logs`
* **Content-Type**: `text/plain`
* **Response**: Raw contents of `text_messages.log`.

---

### 5. Manual Emergency Overrides

#### How to Prevent Texts from Sending
If you do not want texts to send for a given week:
* Simply **do not remove `CALCULATED`** from the Google Sheet title.
* Or change individual student status (Column B) to `"Hold"` or `"Paid"`.

#### How to Force a Resend
If a parent requests their invoice text again:
1. Clear Column B (Status) and Column L (Timestamp) for that student row in Google Sheets.
2. Call `POST /api/tutoring/run-send-texts?sheet_id=<SHEET_ID>`.

## Google authorization

Scopes (in `services/tutoring/google_auth.py`): `calendar.readonly`, `drive`, `spreadsheets`, `gmail.send`, `gmail.compose` (invoice drafts).

1. In Google Cloud Console, add `https://dev.stepheng753.com/api/tutoring/oauth/callback` (and `http://localhost:5000/api/tutoring/oauth/callback` for local work) to the OAuth client's authorized redirect URIs.
2. Save the client secret file as `config/credentials/google_oauth.json`.
3. Sign in to the app, then open `/api/tutoring/oauth/login` (the dashboard's **Authorize Google Account** button) and allow access.
4. Google returns to `/api/tutoring/oauth/callback`. It is the only unauthenticated Google route and accepts a request only with the single-use `state` issued to the same browser (10 minutes, signed cookie, with PKCE).
5. The token is written to `config/credentials/google_token.json` and refreshed automatically.

If the OAuth consent screen is in "Testing" status, Google expires refresh tokens after 7 days. Publish it, or add your address as a test user.
