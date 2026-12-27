#!/usr/bin/env bash
# Calls one scheduled endpoint and appends the response to its log.
# The login is read from config/credentials/auth.json inside Python, so it never
# appears on a command line or in the crontab.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

case "${1:-}" in
  calc) path=/api/tutoring/run-calc; log=tutoring.log ;;
  texts) path=/api/tutoring/run-send-texts; log=tutoring.log ;;
  recurring-invoices) path=/api/invoices/recurring/run; log=invoices.log ;;
  *) echo "Usage: scripts/cron.sh <calc|texts|recurring-invoices>" >&2; exit 2 ;;
esac

mkdir -p "$ROOT/backend/data/logs"
exec python3 -I - "$ROOT/config/credentials/auth.json" "https://dev.stepheng753.com$path" >>"$ROOT/backend/data/logs/$log" 2>&1 <<'PY'
import base64
import datetime
import json
import sys
import urllib.error
import urllib.request

auth_file, url = sys.argv[1:]
stamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    # Never carry the Authorization header to another address
    def redirect_request(self, *args, **kwargs):
        return None


try:
    with open(auth_file, encoding="utf-8") as f:
        login = json.load(f)
    token = base64.b64encode(f"{login['username']}:{login['password']}".encode()).decode()
    request = urllib.request.Request(url, data=b"", method="POST", headers={"Authorization": f"Basic {token}"})
    with urllib.request.build_opener(NoRedirect).open(request, timeout=300) as response:
        print(f"[{stamp}] POST {url} -> {response.status} {response.read().decode(errors='replace').strip()}")
except urllib.error.HTTPError as e:
    print(f"[{stamp}] POST {url} -> {e.code} {e.read().decode(errors='replace').strip()}")
    sys.exit(1)
except Exception as e:
    print(f"[{stamp}] POST {url} failed: {type(e).__name__}: {e}")
    sys.exit(1)
PY
