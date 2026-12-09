# First production deploy

| | Value |
|---|---|
| Frontend | `https://syslab.tedu.com.vn`: Ansible app `syslab-web`, static, `/var/www/syslab-web/current` |
| API | `https://api-syslab.tedu.com.vn`: Ansible app `syslab-api`, systemd `syslab-api`, port 5070, env `/etc/syslab-api.env` |
| Database | PostgreSQL `syslab`, user `syslab` (the API applies EF Core migrations on startup) |
| Redis | Existing server Redis; the API uses keys under `syslab:rl:` (rate-limit counters, all expiring) |
| Secrets | `vault_syslab_db_password` and the existing `vault_redis_password` in `server-infrastructure-iac/group_vars/vault.yml`; nothing new to create |
| Workflows | `.github/workflows/deploy-syslab-api.yml`, `deploy-syslab-web.yml` (self-hosted runner `tedu-prod`) |

Infrastructure lives in the separate Ansible repository `server-infrastructure-iac` (`group_vars/production.yml`,
apps `syslab-api` and `syslab-web`, database `syslab`).

## Steps

1. **GitHub repository variables:** leave `VITE_API_BASE_URL` and `VITE_PUBLIC_SITE_URL` unset to use
   `.env.production`, or set them to `https://api-syslab.tedu.com.vn` and `https://syslab.tedu.com.vn`.
   Optional secrets: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`.
2. **DNS:** create records for `syslab.tedu.com.vn` and `api-syslab.tedu.com.vn` pointing at the production server
   (Cloudflare proxied, like the other `tedu.com.vn` hosts; both vhosts set `trust_cloudflare_proxy`). Wait until
   they resolve, because certbot needs them.
3. **Push to `master`.** Both workflows run:
   - `deploy-syslab-api` stages `/tmp/artifacts/syslab-api.zip` and stops with a warning that the service does not
     exist yet. That is expected on the first run.
   - `deploy-syslab-web` unpacks into `/var/www/syslab-web/current` and warns that there is no nginx vhost yet.
4. **Create the database, then the env file, systemd unit, vhosts and certificates** (in `server-infrastructure-iac`):

   ```bash
   ansible-playbook playbooks/setup-server.yml --tags postgres --check --diff   # database + user `syslab`
   ansible-playbook playbooks/setup-server.yml --tags postgres
   ansible-playbook playbooks/deploy-apps.yml --check --diff -e '{"target_apps":["syslab-api","syslab-web"]}'
   ansible-playbook playbooks/deploy-apps.yml -e '{"target_apps":["syslab-api","syslab-web"]}'
   ```
5. **Verify:** run `curl https://api-syslab.tedu.com.vn/health`, then open `https://syslab.tedu.com.vn`, open the
   playground, save a project and reload. Confirm in DevTools that requests carry `X-Guest-Id` and there are no CORS
   errors, and in the API log that there is no "Rate limiter unavailable (Redis)" warning. Check the link preview
   with an Open Graph debugger.

From then on, every push to `master` that touches the frontend or backend deploys automatically.

## Configuration touch points

- **CORS:** `Cors:AllowedOrigins` in `appsettings.json` (localhost dev servers + `https://syslab.tedu.com.vn`).
  Override it with `Cors__AllowedOrigins`.
- **API URL in the frontend build:** `VITE_API_BASE_URL` in `.env.production` or the repository variable.
- **Canonical / Open Graph URLs:** `VITE_PUBLIC_SITE_URL` in `.env.production` or the repository variable.
- **Redis:** `ConnectionStrings__Redis` in `/etc/syslab-api.env`, set in `group_vars/production.yml` as
  `localhost:6379,password={{ vault_redis_password }},abortConnect=false` (StackExchange.Redis syntax, not a
  `redis://` URI). Required in Production: the API refuses to start without it. Limits: `RateLimiting__…`, retention:
  `DataRetention__…` environment variables (see [GUEST_ACCESS.md](GUEST_ACCESS.md)).
- **Client IP:** both vhosts set `trust_cloudflare_proxy: true` (nginx `real_ip` from Cloudflare) and nginx sends
  `X-Forwarded-For`, so the API sees the real visitor IP for its per-IP limits.
- **Logs:** both vhosts set `anonymize_logs: true` and `log_retention_days: 14`; logs are in
  `/var/log/nginx/sites/syslab-api/` and `/var/log/nginx/sites/syslab-web/`.
- **Not applicable:** the app has no accounts, OAuth providers, auth callback URLs, cookies, JWT keys, outgoing
  email or webhooks.
