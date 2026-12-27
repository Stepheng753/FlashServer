# Migrating the server from the Flask layout

Run on `flash-server`, in order, **before** the new code is merged to `main` (a push to `main` deploys, and the deploy expects `~/Development/FlashServer` with these files in place). The site is down from step 1 to step 7.

1. Stop the old stack and the old cron jobs.
   ```bash
   cd /home/flash-server/Development/BackendServer
   docker compose down
   crontab -e            # comment out the three old curl lines
   ```
2. Back up, then rename the checkout.
   ```bash
   tar czf ~/backendserver-backup.tgz data config modules/TutoringCalculator/keys modules/TutoringCalculator/logs modules/InvoiceGenerator/logs
   chmod 600 ~/backendserver-backup.tgz
   cd .. && mv BackendServer FlashServer && cd FlashServer
   ```
3. Get the new code (after it is merged; if the merge triggered a deploy that failed, continue here).
   ```bash
   git checkout -q main && git pull --ff-only origin main
   ```
4. Move data and logs. Ignore a `cp` error for a log that does not exist.
   ```bash
   mkdir -p backend/data/logs config/credentials
   cp -p data/*.db* backend/data/
   cp -p modules/TutoringCalculator/logs/text_messages.log backend/data/logs/
   cp -p modules/TutoringCalculator/logs/cron.log backend/data/logs/tutoring.log
   cp -p modules/InvoiceGenerator/logs/cron.log backend/data/logs/invoices.log
   cp -p modules/TutoringCalculator/keys/token.pickle config/credentials/token.pickle
   sudo chown -R 1000:1000 backend/data config
   ```
5. Convert the configuration and Google token. This writes `config/app.json` and `config/credentials/{auth,twilio,simplefin,google_oauth,google_token}.json`. It never overwrites, and prints `SKIPPED` for anything it could not build; resolve those before going on.
   ```bash
   docker compose -f infra/compose.yml build api
   docker compose -f infra/compose.yml run --rm --no-deps api python -m app.cli migrate
   ```
6. In Google Cloud Console, add `https://dev.stepheng753.com/api/tutoring/oauth/callback` to the OAuth client's authorized redirect URIs.
7. Start and check.
   ```bash
   ./scripts/system.sh --start
   curl -fsS https://dev.stepheng753.com/api/health
   ```
   Sign in at `/login`, and check the To-Do board, invoices, finance balances, and that `/tutoring` shows "Google Cloud Connected".
8. Install the new [crontab lines](SETUP.md#crontab). `scripts/cron.sh recurring-invoices` is safe to run by hand to test the login; `calc` and `texts` do real work.
9. Once everything checks out, remove what the old layout leaves behind (none of it is tracked any more). Review `git status --ignored` first.
   ```bash
   rm config/config.json config/secrets.json config/StephenG753-OAuth.json config/credentials/token.pickle
   rm -r data modules index
   rm -rf .venv __pycache__
   rm -f docs/setup/setup.conf && rmdir docs/setup
   ```
   Keep `~/backendserver-backup.tgz` until you are satisfied, then delete it: it contains secrets.

The old host nginx and systemd setup was already replaced by Traefik and Docker; nothing there needs changing.

## Behaviour that changed

* Every API path is under `/api`. The `/TutoringCalculator`, `/InvoiceGenerator` and `/Finance` prefixes and root aliases such as `/run-calc` or `/api/send-texts` are gone. External scripts must use the `/api/...` paths.
* The pages ask for sign-in on `/login` instead of a browser password popup.
* Cross-origin browser access (CORS) is no longer allowed.
