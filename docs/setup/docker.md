# Running in Docker

`compose.yml` runs the API behind Traefik (from the `Services` repo), which handles HTTPS for dev.stepheng753.com.
Nginx and the systemd unit are no longer used; `server.md`, `website.md` and `dns-and-ssl.md` describe the old setup.

`config/`, `data/` and the TutoringCalculator `keys/` and `logs/` folders are mounted from the repo, so they survive rebuilds.

```bash
docker compose up -d --build --wait
```

Logs: `docker compose logs -f` or Dozzle at http://192.168.68.55:8082. Pushing to `main` redeploys through GitHub Actions.
