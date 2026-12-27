#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE=(docker compose -f "$ROOT/infra/compose.yml")
VENV="$ROOT/backend/.venv"

usage() {
  cat <<'USAGE'
Usage: scripts/system.sh <command> [--dev]

  --start     Build and start the containers, waiting until healthy
  --stop      Stop and remove the containers
  --restart   Stop, then start
  --status    Show the containers
  --test      Front-end tests and build, then back-end tests
  --help      Show this help

  --dev       With --start or --restart: run uvicorn (:5000) and Vite (:5173) locally
              with reload instead of Docker. Ctrl+C stops both.
USAGE
}

install_backend() {
  if ! "$VENV/bin/python" -c 'import fastapi, pytest' >/dev/null 2>&1; then
    python3 -m venv --clear "$VENV"
    "$VENV/bin/python" -m pip install -q -r "$ROOT/backend/requirements-dev.txt"
  fi
}

install_frontend() {
  if [[ ! -x "$ROOT/frontend/node_modules/.bin/vite" ]]; then
    (cd "$ROOT/frontend" && npm ci)
  fi
}

dev() {
  install_backend
  install_frontend
  local pids=()
  # Only the two processes started here are ever signalled
  trap 'kill "${pids[@]}" 2>/dev/null || true' EXIT
  trap 'exit 0' INT TERM
  (cd "$ROOT/backend" && exec "$VENV/bin/python" -m uvicorn app.main:app --reload --host 127.0.0.1 --port 5000) &
  pids+=($!)
  (cd "$ROOT/frontend" && exec node_modules/.bin/vite) &
  pids+=($!)
  wait -n
}

run_tests() {
  install_frontend
  install_backend
  (cd "$ROOT/frontend" && npm test && npm run build)
  (cd "$ROOT/backend" && "$VENV/bin/python" -m pytest -q)
}

command=""
dev_mode=0
for arg in "$@"; do
  case "$arg" in
    --dev) dev_mode=1 ;;
    --start | --stop | --restart | --status | --test) command="$arg" ;;
    --help | -h) usage; exit 0 ;;
    *) echo "Unknown option: $arg" >&2; usage >&2; exit 2 ;;
  esac
done

case "$command" in
  --start | --restart)
    if ((dev_mode)); then
      dev
    else
      if [[ "$command" == --restart ]]; then "${COMPOSE[@]}" down; fi
      "${COMPOSE[@]}" up -d --build --wait
    fi
    ;;
  --stop) "${COMPOSE[@]}" down ;;
  --status) "${COMPOSE[@]}" ps ;;
  --test) run_tests ;;
  *) usage >&2; exit 2 ;;
esac
