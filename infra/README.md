# Infrastructure

| File | Purpose |
| :--- | :--- |
| `compose.yml` | Project `flashserver`: `flashserver-api` and `flashserver-web`, routed by Traefik |
| `api.Dockerfile` | Python 3.12, uvicorn with four workers |
| `web.Dockerfile`, `nginx.conf` | Vite build served by nginx |

The API container mounts `config/` and `backend/data/`, shares the host PID namespace for the process list, reads `/media/NetworkShare` read-only, and reaches Docker through the socket proxy.
