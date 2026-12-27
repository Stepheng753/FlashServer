<div align="center">

<img src="frontend/public/static/flash.gif" alt="Flash Server" width="200" style="border-radius: 12px; margin-bottom: 16px;" />

# ⚡ Flash Server
**Centralized Infrastructure API, System Telemetry & Operational Automation Hub**

[![Status](https://img.shields.io/badge/Status-Active-success?style=for-the-badge)](/)
[![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.117-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://docs.docker.com/compose/)

*Flash Server is the dashboard, API and automation hub for Stephen Giang's infrastructure (`flash-server` at `dev.stepheng753.com`).*

---

</div>

## 📑 Table of Contents

- [🌟 Core Identity & Architecture](#-core-identity--architecture)
- [🛠️ Technology Stack](#️-technology-stack)
- [🏗️ Repository Structure](#️-repository-structure)
- [🖥️ System Monitoring](#️-system-monitoring)
- [🎓 Tutoring Billing Automation](#-tutoring-billing-automation)
- [📝 To-Do Board](#-to-do-board)
- [📄 Invoice Generator](#-invoice-generator)
- [💰 Financial Dashboard](#-financial-dashboard)
- [🧪 Testing](#-testing)
- [📚 Project Documentation](#-project-documentation)
- [🔐 Configuration & Secrets](#-configuration--secrets)
- [🚀 Local Development](#-local-development)
- [⚙️ CI/CD Deployment & Cron Schedules](#️-cicd-deployment--cron-schedules)

---

## 🌟 Core Identity & Architecture

```
Browser / cron ──> https://dev.stepheng753.com
                          │
                          ▼
                       Traefik
             ┌────────────┴─────────────┐
             │ /api                     │ everything else
             ▼                          ▼
     flashserver-api             flashserver-web
     FastAPI + uvicorn           nginx + React build
             │
             ├── SQLite (backend/data), logs
             ├── Google Calendar, Drive, Sheets, Gmail
             ├── Twilio SMS, SimpleFIN Bridge
             └── Docker socket proxy (service checks)
```

- **Fail-safe billing:** a person removes `CALCULATED` from a sheet's title before any payment text is sent.
- **No PDFs on disk:** invoices are rendered in memory and streamed.
- **One login:** a session cookie in the browser, HTTP Basic for scripts.

---

## 🛠️ Technology Stack

| Layer | Tools |
| :--- | :--- |
| Front end | React 19, TypeScript (strict), Vite, Chart.js, DOMPurify |
| API | Python 3.12, FastAPI, uvicorn |
| Data | SQLite (WAL), JSON config and credential files |
| Integrations | Google APIs, Twilio REST, SimpleFIN, psutil, ReportLab |
| Delivery | Docker Compose, Traefik, nginx, GitHub Actions over Tailscale |

---

## 🏗️ Repository Structure

| Directory | Contents |
| :--- | :--- |
| [`backend/`](backend/README.md) | FastAPI app, services, tests, runtime data |
| [`frontend/`](frontend/README.md) | React app |
| [`config/`](config/README.md) | Settings, credentials (gitignored), examples |
| [`infra/`](infra/README.md) | Compose file, Dockerfiles, nginx |
| [`scripts/`](scripts/README.md) | `system.sh`, `cron.sh` |
| [`docs/`](docs/README.md) | Documentation |
| [`.github/workflows/`](.github/workflows/README.md) | Test and deploy |

---

## 🖥️ System Monitoring

`/monitoring` shows CPU, memory, storage and host details, the top ten processes by RAM or CPU, every storage mount, and a health matrix of the homelab services. It refreshes every ten seconds. See [MONITORING.md](docs/MONITORING.md).

## 🎓 Tutoring Billing Automation

`/tutoring` runs the weekly cycle: hours from Google Calendar, unpaid balances from last week's sheet, a new sheet titled `CALCULATED`, a summary email, and SMS reminders once a person approves. See [TUTORING.md](docs/TUTORING.md).

## 📝 To-Do Board

`/todo` is a category board with drag-and-drop ordering, weekday and size tags, a focus mode, and archiving with restore. See [TODO.md](docs/TODO.md).

## 📄 Invoice Generator

`/invoices` manages senders, clients, presets and recurring invoices, calculates hours from calendars, renders vector PDFs and emails them through Gmail. See [INVOICES.md](docs/INVOICES.md).

## 💰 Financial Dashboard

`/finance` shows net worth, accounts (SimpleFIN or manual), portfolio history, a monthly budget and a retirement projection. See [FINANCE.md](docs/FINANCE.md).

---

## 🧪 Testing

```bash
./scripts/system.sh --test
```

Vitest for the front end, pytest for the back end. Tests use temporary databases and mock every external service. See [TESTING.md](docs/TESTING.md).

## 📚 Project Documentation

[Architecture](docs/ARCHITECTURE.md) · [Setup](docs/SETUP.md) · [Server migration](docs/MIGRATION.md) · [Testing](docs/TESTING.md) · [all documents](docs/README.md). The API reference is served at `/api/docs` after sign-in.

---

## 🔐 Configuration & Secrets

| Path | Contents |
| :--- | :--- |
| `config/app.json` | Non-secret settings |
| `config/credentials/*.json` | Login, session key, Twilio, Google OAuth client and token, SimpleFIN |
| `config/examples/` | Tracked examples with fake values |

Nothing under `config/` except the examples is tracked, and there are no `.env` files.

---

## 🚀 Local Development

```bash
./scripts/system.sh --start --dev   # http://localhost:5173
```

First-time setup is described in [SETUP.md](docs/SETUP.md).

---

## ⚙️ CI/CD Deployment & Cron Schedules

A push to `main` runs the tests and, if they pass, deploys over Tailscale with `./scripts/system.sh --start`.

| When (Pacific) | Command |
| :--- | :--- |
| Monday 04:00 | `scripts/cron.sh calc` |
| Monday 12:00 | `scripts/cron.sh texts` |
| Daily 02:00 | `scripts/cron.sh recurring-invoices` |

---

<div align="center">
  <i>Developed and engineered for Stephen Giang's Production Infrastructure</i>
</div>
