# Architecture

```
Browser / cron
      |  https://dev.stepheng753.com
      v
   Traefik ---- PathPrefix(/api) ----> flashserver-api  (FastAPI, uvicorn x4, :5000)
      |                                   |  backend/data/*.db, logs
      |                                   |  config/app.json, config/credentials/*.json
      |                                   +--> Google, Twilio, SimpleFIN, Docker socket proxy
      +---- everything else -----------> flashserver-web  (nginx serving the React build, :80)
```

## Routes

Every API route is under `/api`; the interactive reference is `/api/docs` (sign-in required).

| Prefix | Purpose |
| :--- | :--- |
| `/api/health` | Public liveness check |
| `/api/whoami` | Public signed-in check for the portfolio site |
| `/api/auth` | `login`, `logout`, `me` |
| `/api/todo` | To-Do board |
| `/api/invoices` | Invoices, presets, clients, senders, calendar hours, email, PDF |
| `/api/finance` | Accounts, history, budget, SimpleFIN |
| `/api/tutoring` | Weekly billing, texts, Google OAuth |
| `/api/monitoring` | Telemetry and diagnostics |

Pages: `/todo`, `/monitoring`, `/tutoring`, `/invoices`, `/invoices/:id/preview`, `/finance`, `/login`, `/privacy` (public). `/` goes to `/todo`. Each page is a full load with its own stylesheet.

## Authentication

* **Browser:** the `/login` page posts to `POST /api/auth/login`, which sets `flash_session`, a signed `HttpOnly`, `Secure`, `SameSite=Lax` cookie valid for 30 days. Changing the password ends every session.
* **Scripts:** HTTP Basic with the same username and password.
* A `401` never carries `WWW-Authenticate`, so browsers show no password popup.
* **CSRF:** unsafe methods are refused (`403`) when the `Origin` (or `Sec-Fetch-Site`) header names another origin, including sibling subdomains. Scripts send neither header. The only CORS exception is `GET /api/whoami`, which lets `https://stepheng753.com` (and `www`) ask whether the browser is signed in (`{"authenticated": true|false}`, always `200`); other origins cannot read the API.
* The session signing key is `config/credentials/session.json`, generated on first use.
* The pages themselves are static files with no data in them; everything they show comes from the authenticated API.

## Configuration and data

| Path | Contents |
| :--- | :--- |
| `config/app.json` | Non-secret settings (calendar, folder and sheet IDs, notification address, `APP_HOST`, `HOURS_CALENDARS`) |
| `config/credentials/` | `auth`, `twilio`, `google_oauth`, `google_token`, `simplefin`, `session` (`.json`) |
| `config/examples/` | Tracked examples with fake values |
| `backend/data/` | `tasks.db`, `invoices.db`, `finance.db`, `logs/` |

Credential files are written atomically (temporary file and rename) under a file lock, so the worker processes never see a partial file. The API refuses to start if `app.json`, `auth.json` or a database is missing.
