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
  load profiles (baseline, morning ramp, flash crowd, ramp-then-spike), fault injection, zone outages and a seedable RNG.
- **Templates with lessons** – 9 reference architectures, each with an incident scenario and a lesson card.
- **Versions & compare** – save snapshots of a diagram, restore them, and compare two versions side by side
  (structural diff plus a headless simulation run of both).
- **Export** – PNG, JSON, and a ready-to-run [k6](https://k6.io) load-test script generated from the diagram.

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
docs/                                  Architecture, API, data format, guest access, k6 export
.github/workflows/                     CI and deploy pipelines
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
| API (systemd service, port 5070) | https://api-syslab.tedu.com.vn | `.github/workflows/deploy-syslab-api.yml` |

- **CI** (`ci.yml`) builds and tests both apps on GitHub-hosted runners for every pull request and feature-branch push.
- **CD** runs on push to `master` (only when the relevant paths change) on the self-hosted runner `tedu-prod`,
  which lives on the production server. Each deploy builds, tests, unpacks a new release under
  `/var/www/<app>/releases/`, switches the `current` symlink and (for the API) restarts the service and checks
  `/health`, rolling back if it fails.
- **Infrastructure** – nginx vhosts, SSL, the systemd unit, the PostgreSQL database and all runtime secrets are
  managed in the separate Ansible repository `server-infrastructure-iac` (apps `syslab-api` and `syslab-web`).
  Secrets live in Ansible Vault and reach the API as environment variables; none are stored in GitHub.
- **Optional GitHub secrets**: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` for deploy notifications.
  **Optional repository variables**: `VITE_API_BASE_URL` and `VITE_PUBLIC_SITE_URL` to override the API URL and the
  public site URL baked into the frontend build.
- **CORS**: the API reads its allowed origins from `Cors:AllowedOrigins` (comma-separated, in `appsettings.json`);
  override it on the server with the `Cors__AllowedOrigins` environment variable.
- **First production deploy** (DNS, Ansible, order of steps): see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Documentation

| Doc | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the editor, simulation engine and backend fit together |
| [docs/BRANDING.md](docs/BRANDING.md) | SysLab brand identity, colours, logo assets and where they are used |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | First production deploy: DNS, Ansible, workflows, verification |
| [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) | REST endpoints and payloads |
| [docs/DATA_STRUCTURE.md](docs/DATA_STRUCTURE.md) | Database tables and the schema v2 diagram format |
| [docs/GUEST_ACCESS.md](docs/GUEST_ACCESS.md) | Anonymous guest ids, ownership, rate limits, privacy |
| [docs/K6_EXPORT_FEATURE.md](docs/K6_EXPORT_FEATURE.md) | Mapping from diagram to k6 script |
| [src/backend/README.md](src/backend/README.md) | Backend projects, configuration, local setup |
| [src/frontend/system-design-playground/README.md](src/frontend/system-design-playground/README.md) | Frontend folder guide |
