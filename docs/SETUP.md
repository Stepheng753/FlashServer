# Setup

For an existing server that ran the Flask version, follow [MIGRATION.md](MIGRATION.md) instead.

## New install

Needs Docker with Compose, and the shared `proxy` (Traefik) and `socket` (Docker socket proxy) networks.

1. `mkdir -p config/credentials backend/data/logs`
2. Copy `config/examples/app.json` to `config/app.json`, and `auth.json`, `twilio.json`, `google_oauth.json` to `config/credentials/`, then fill them in. `simplefin.json` and `google_token.json` are written by the app.
3. Create empty databases: `docker compose -f infra/compose.yml run --rm --no-deps api python -m app.cli init-db`
4. `./scripts/system.sh --start`
5. Authorize Google ([TUTORING.md](TUTORING.md#google-authorization)).

The containers run as uid 1000, which must be able to write `config/` and `backend/data/`.

## Local development

```bash
./scripts/system.sh --start --dev   # uvicorn on :5000 and Vite on :5173, both with reload
./scripts/system.sh --test
```

Open `http://localhost:5173`. Google OAuth works locally only through port 5000's redirect URI.

## Crontab

The server clock is Pacific time. `scripts/cron.sh` reads the login from `config/credentials/auth.json` (never from a command line) and appends to `backend/data/logs/`.

```cron
0 4 * * 1  /home/flash-server/Development/FlashServer/scripts/cron.sh calc
0 12 * * 1 /home/flash-server/Development/FlashServer/scripts/cron.sh texts
0 2 * * *  /home/flash-server/Development/FlashServer/scripts/cron.sh recurring-invoices
```
