# Deployment

| | Value |
|---|---|
| Frontend | `https://syslab.tedu.com.vn`: static SPA |
| API | `https://api-syslab.tedu.com.vn`: ASP.NET Core service (applies EF Core migrations on startup) |
| Data | PostgreSQL; Redis for rate-limit counters (keys under `syslab:rl:`, all expiring) |
| Workflows | `.github/workflows/deploy-syslab-api.yml`, `deploy-syslab-web.yml` |
| Infrastructure | A separate, private Ansible repository (server, runner, database, Redis, nginx, SSL, secrets) |

This repository is public. It holds no secrets, server addresses or server-side scripts, and no workflow runs
automatically on pull requests or feature branches.

## Pipeline

```
push to master / manual run
  └─ build    GitHub-hosted runner: restore, build, test, package. No secrets.
       └─ deploy   waits for approval of the `production` environment
                   then: dedicated runner on the server → release script → health check / rollback
            └─ notify   optional Telegram message
```

- **build** runs on GitHub's machines, so no code from this repository is built or executed on the server.
- **deploy** runs only after a reviewer approves it. It runs on a self-hosted runner reserved for this repository,
  under a system user without general `sudo`. That user may run only the server's release script, and only for
  `syslab-api` and `syslab-web`. The job downloads the build artifact and pipes it to that script; it does not check
  out the code.
- The release script (managed by the infrastructure repository) unpacks the artifact into a new release, rejects
  archives containing symlinks or missing the entry file, switches the `current` symlink atomically, and for the API
  restarts the service and checks `/health`, rolling back to the previous release if it fails. It never prints
  service logs, because job logs of a public repository are public.

### Approving a deploy

1. After `build` succeeds, the run shows **Review deployments** (and Telegram sends "waiting for deploy approval" if
   configured).
2. Open the run → **Review deployments** → tick `production` → **Approve and deploy**, or **Reject**.
3. Approval waits up to 30 days. If a newer run for the same app starts, the older pending one is cancelled.

To deploy without a new commit (for example to redeploy after an infrastructure change), use **Actions → Deploy
syslab-api / Deploy syslab-web → Run workflow** on `master`; it still needs approval.

## GitHub repository settings

Run once. `OWNER/REPO` is this repository; the reviewer is your GitHub user.

1. **Environment `production`**, with a required reviewer and deployments from `master` only:

   ```bash
   REPO=OWNER/REPO
   ME=$(gh api user -q .id)
   gh api -X PUT "repos/$REPO/environments/production" --input - <<EOF
   {
     "reviewers": [{ "type": "User", "id": $ME }],
     "prevent_self_review": false,
     "deployment_branch_policy": { "protected_branches": false, "custom_branch_policies": true }
   }
   EOF
   gh api -X POST "repos/$REPO/environments/production/deployment-branch-policies" -f name=master -f type=branch
   ```

   `prevent_self_review` must stay `false` while you are the only reviewer, or nobody can approve your own pushes.

2. **Pull requests from forks never run without approval**, and workflows get a read-only token:

   ```bash
   gh api -X PUT "repos/$REPO/actions/permissions/fork-pr-contributor-approval" -f approval_policy=all_external_contributors
   gh api -X PUT "repos/$REPO/actions/permissions/workflow" -f default_workflow_permissions=read -F can_approve_pull_request_reviews=false
   ```

   Never approve a workflow run from a fork without reading its changes to `.github/`: a modified workflow could
   target the self-hosted runner.

3. **Optional:** secrets `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`; variables `VITE_API_BASE_URL`,
   `VITE_PUBLIC_SITE_URL` (unset means the values in `.env.production`).

4. **Optional, recommended:** protect `master` (no force pushes or deletion), so that only you can change the
   workflow files that the deploy job runs.

## First deploy

1. **DNS:** `syslab.tedu.com.vn` and `api-syslab.tedu.com.vn` point at the production server through Cloudflare.
2. **Infrastructure** (in the infrastructure repository): create the database, install the dedicated runner and
   release script, then create the service, env file, nginx vhosts and certificates.
3. **Push to `master`** (or run both workflows manually) and approve. On the very first run the API service may not
   exist yet: the release script stages the artifact and exits with a warning. Run the infrastructure app
   deployment, then re-run the workflow.
4. **Verify:** `curl https://api-syslab.tedu.com.vn/health`, then open `https://syslab.tedu.com.vn`, open the
   playground, save a project and reload. In DevTools, requests carry `X-Guest-Id` and there are no CORS errors.

## Configuration touch points

- **CORS:** `Cors:AllowedOrigins` in `appsettings.json` (localhost dev servers + `https://syslab.tedu.com.vn`);
  override with the `Cors__AllowedOrigins` environment variable.
- **API URL in the frontend build:** `VITE_API_BASE_URL` in `.env.production` or the repository variable.
- **Canonical / Open Graph URLs:** `VITE_PUBLIC_SITE_URL` in `.env.production` or the repository variable.
- **Redis:** `ConnectionStrings__Redis`, StackExchange.Redis syntax (`host:port,password=…,abortConnect=false`, not
  a `redis://` URI). Required in Production: the API refuses to start without it. Limits: `RateLimiting__…`,
  retention: `DataRetention__…` environment variables (see [GUEST_ACCESS.md](GUEST_ACCESS.md)).
- **Client IP:** nginx restores the visitor IP from Cloudflare and sends `X-Forwarded-For`, so per-IP limits see the
  real visitor.
- **Logs:** nginx access logs for both sites keep only an anonymized IP (/24, IPv6 /48), no query string, and are
  kept 14 days.
- **Not applicable:** the app has no accounts, OAuth providers, auth callback URLs, cookies, JWT keys, outgoing
  email or webhooks.
