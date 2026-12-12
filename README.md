<p align="center">
  <img src="src/frontend/system-design-playground/public/brand/syslab-logo.png" alt="SysLab – Explore. Experiment. Engineer." width="480" />
</p>

# SysLab by TEDU

**Explore. Experiment. Engineer.**

SysLab is a free engineering playground for developers to explore, experiment with, and learn system design,
software architecture, and engineering concepts. It is part of the [TEDU](https://tedu.com.vn) developer education
ecosystem and supports hands-on practice for the TEDU-70 System Design course.

Draw an architecture from real cloud and open-source components, press **Run**, and watch it handle load in real
time: requests and responses flowing over every connection, CPU / memory / queue depth per node, p50/p95/p99
latency, errors, crashes and auto-restarts.

**Live:** https://syslab.tedu.com.vn

> SysLab was previously called *System Design Playground*. The repository, the frontend folder and the .NET
> solution / namespaces still carry the old name; see [docs/BRANDING.md](docs/BRANDING.md).

## Features

- **Component library** – 224 components (AWS, GCP, Azure, open source, clients) grouped into 21 behavioural kinds
  such as load balancer, cache, queue, database and CDN.
- **In-browser simulation** – a deterministic 0.1 s time-step engine running in a Web Worker, with queueing models,
  load profiles (baseline, morning ramp, flash crowd, ramp-then-spike), fault injection (kill, latency, errors, poison messages, cache flush), zone outages and a seedable RNG.
- **Resilience and routing** – per-connection timeout, retries with exponential backoff and a circuit breaker (watch a
  retry storm take a service down); round-robin or least-connections load balancing; token-bucket rate limits with burst;
  dead-letter queues; replica lag with stale reads.
- **Cost estimate** – rough monthly USD per node and for the whole design at the live load, also shown in Compare.
- **Templates with lessons** – 12 reference architectures, each with an incident scenario and a lesson card, including
  `tedushop`, `flash-sale` and `retry-storm` for the TEDU-70 labs. Open one directly with `/editor?template=<id>`.
- **Versions & compare** – save snapshots of a diagram, restore them, and compare two versions side by side
  (structural diff plus a headless simulation run of both).
- **Export** – PNG and JSON (import the JSON again to share a diagram).

## Tech stack

| Layer | Stack |
|---|---|
| Frontend | React 19, TypeScript, Vite 6, React Flow 11, Zustand 5, Recharts 3, Tailwind (CDN), Vitest |
| Backend | .NET 10 Minimal API, Clean Architecture, MediatR, EF Core 10 + Npgsql, Redis (rate limiting), xUnit |
| Database | PostgreSQL (diagram content stored as `jsonb`) |
| CI/CD | GitHub Actions, self-hosted runner on the production server, Ansible-managed nginx + systemd |

## Repository layout

```
src/
  frontend/system-design-playground/   React app (editor, simulation engine, templates)
  backend/                             .NET solution (Api, Application, Domain, Infrastructure, Tests)
  shared/catalog/                      Component kinds + catalog JSON shared by frontend and backend
docs/                                  Architecture, API, data format, guest access
.github/workflows/                     Deploy pipelines (approval required)
```

## Getting started

Prerequisites: **Node.js 20+**, **.NET 10 SDK**, **PostgreSQL 15+**, **Redis 6+** in production only (locally, rate-limit counters stay in memory).

### 1. Backend

```bash
cd src/backend/SystemDesign.Api
cp appsettings.Development.example.json appsettings.Development.json   # gitignored; fill in the DB connection
dotnet run --launch-profile https
```

The API listens on `https://localhost:7074` and applies database migrations on startup.
API reference: `https://localhost:7074/scalar/v1`.

### 2. Frontend

```bash
cd src/frontend/system-design-playground
npm install
npm run dev          # http://localhost:3000
```

The API base URL comes from `VITE_API_BASE_URL` (`.env.development` points at `http://localhost:5209`).
`VITE_PUBLIC_SITE_URL` is the site's own public origin, used for canonical and Open Graph URLs
(`http://localhost:3000` in development, `https://syslab.tedu.com.vn` in production).
There is no sign-in. The home page is public; opening the playground gives the browser an anonymous guest id (in `localStorage`) that owns its projects on the server.

### 3. Tests

```bash
cd src/backend && dotnet test
cd src/frontend/system-design-playground && npm test && npx tsc --noEmit
```

## Deployment

| App | URL | Workflow |
|---|---|---|
| Frontend (static SPA) | https://syslab.tedu.com.vn | `.github/workflows/deploy-syslab-web.yml` |
| API | https://api-syslab.tedu.com.vn | `.github/workflows/deploy-syslab-api.yml` |

- **No automatic CI.** Pull requests and feature branches do not trigger any workflow.
- **CD needs approval.** A push to `master` (or a manual run) builds and tests on a GitHub-hosted runner, then the
  deploy job waits for a reviewer to approve the `production` environment. Only after approval does a dedicated,
  low-privilege runner on the server hand the artifact to a release script, which switches to the new release and
  (for the API) checks `/health`, rolling back if it fails.
- **Infrastructure and secrets** (server, runner, database, Redis, nginx, SSL) are managed in a separate, private
  Ansible repository. Runtime secrets reach the API as environment variables; none are stored in this repository
  or in GitHub.
- **Optional GitHub secrets**: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` for build/approval/deploy notifications.
  **Optional repository variables**: `VITE_API_BASE_URL` and `VITE_PUBLIC_SITE_URL` to override the API URL and the
  public site URL baked into the frontend build.
- **CORS**: the API reads its allowed origins from `Cors:AllowedOrigins` (comma-separated, in `appsettings.json`);
  override it on the server with the `Cors__AllowedOrigins` environment variable.
- **Repository settings, approval flow and first deploy**: see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Documentation

| Doc | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the editor, simulation engine and backend fit together |
| [docs/BRANDING.md](docs/BRANDING.md) | SysLab brand identity, colours, logo assets and where they are used |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Deploy pipeline, approval flow, GitHub settings, first deploy |
| [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) | REST endpoints and payloads |
| [docs/DATA_STRUCTURE.md](docs/DATA_STRUCTURE.md) | Database tables and the schema v2 diagram format |
| [docs/GUEST_ACCESS.md](docs/GUEST_ACCESS.md) | Anonymous guest ids, ownership, rate limits, privacy |
| [src/backend/README.md](src/backend/README.md) | Backend projects, configuration, local setup |
| [src/frontend/system-design-playground/README.md](src/frontend/system-design-playground/README.md) | Frontend folder guide |
