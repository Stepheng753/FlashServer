# Backend

FastAPI app. Every route is under `/api`.

| Path | Contents |
| :--- | :--- |
| `app/main.py` | App, auth middleware, error shapes (`{"error": ...}`) |
| `app/routers/` | `auth`, `todo`, `invoices`, `finance`, `tutoring`, `monitor` |
| `app/services/` | Business logic and database code per module |
| `app/auth.py`, `app/credentials.py` | Sessions, Basic auth, CSRF, JSON credential files |
| `app/cli.py` | `init-db` and `migrate` commands |
| `app/openapi_ops.json` | Endpoint descriptions shown in `/api/docs` |
| `data/` | Databases and logs (gitignored) |
| `tests/` | pytest |

Handlers that block are plain `def`, so they run in the thread pool.

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/python -m pytest -q
```

The Basic header is for scripts such as `scripts/cron.sh`: requests from a browser (those carrying `Sec-Fetch-*` headers) need the session cookie, so a password the browser remembers cannot undo "Log out".
