# Workflows

`deploy.yml` runs on pushes to `main` and on demand: the `test` job runs the front-end tests, build and back-end tests; only if it passes does `deploy` connect over Tailscale, pull on `flash-server` and run `scripts/system.sh --start`.

Secrets: `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET`, `SERVER_IP`, `SSH_PRIVATE_KEY`.
