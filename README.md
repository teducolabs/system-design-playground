# System Design Playground

An interactive whiteboard for learning system design. Draw an architecture from real cloud and open-source
components, press **Run**, and watch it handle load in real time: requests and responses flowing over every
connection, CPU / memory / queue depth per node, p50/p95/p99 latency, errors, crashes and auto-restarts.

**Live:** https://playground.tedu.com.vn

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
| Backend | .NET 10 Minimal API, Clean Architecture, MediatR, EF Core 10 + Npgsql, ASP.NET Identity + JWT, xUnit |
| Database | PostgreSQL (diagram content stored as `jsonb`) |
| CI/CD | GitHub Actions, self-hosted runner on the production server, Ansible-managed nginx + systemd |

## Repository layout

```
src/
  frontend/system-design-playground/   React app (editor, simulation engine, templates)
  backend/                             .NET solution (Api, Application, Domain, Infrastructure, Tests)
  shared/catalog/                      Component kinds + catalog JSON shared by frontend and backend
docs/                                  Architecture, API, data format, auth, k6 export
.github/workflows/                     CI and deploy pipelines
```

## Getting started

Prerequisites: **Node.js 20+**, **.NET 10 SDK**, **PostgreSQL 15+**.

### 1. Backend

```bash
cd src/backend/SystemDesign.Api
cp appsettings.Development.example.json appsettings.Development.json   # gitignored; fill in DB + JWT key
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
All pages require signing in. There is no sign-up endpoint and no seeded account, so users have to be created directly in the database (ASP.NET Identity tables).

### 3. Tests

```bash
cd src/backend && dotnet test
cd src/frontend/system-design-playground && npm test && npx tsc --noEmit
```

## Deployment

| App | URL | Workflow |
|---|---|---|
| Frontend (static SPA) | https://playground.tedu.com.vn | `.github/workflows/deploy-playground-web.yml` |
| API (systemd service, port 5070) | https://playground-api.tedu.com.vn | `.github/workflows/deploy-playground-api.yml` |

- **CI** (`ci.yml`) builds and tests both apps on GitHub-hosted runners for every pull request and feature-branch push.
- **CD** runs on push to `master` (only when the relevant paths change) on the self-hosted runner `tedu-prod`,
  which lives on the production server. Each deploy builds, tests, unpacks a new release under
  `/var/www/<app>/releases/`, switches the `current` symlink and (for the API) restarts the service and checks
  `/health`, rolling back if it fails.
- **Infrastructure** – nginx vhosts, SSL, the systemd unit, the PostgreSQL database and all runtime secrets are
  managed in the separate Ansible repository `server-infrastructure-iac` (apps `playground-api` and `playground-web`).
  Secrets live in Ansible Vault and reach the API as environment variables; none are stored in GitHub.
- **Optional GitHub secrets**: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` for deploy notifications.
  **Optional repository variable**: `VITE_API_BASE_URL` to override the API URL baked into the frontend build.

## Documentation

| Doc | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the editor, simulation engine and backend fit together |
| [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) | REST endpoints and payloads |
| [docs/DATA_STRUCTURE.md](docs/DATA_STRUCTURE.md) | Database tables and the schema v2 diagram format |
| [docs/AUTHENTICATION.md](docs/AUTHENTICATION.md) | JWT auth, roles and ownership rules |
| [docs/K6_EXPORT_FEATURE.md](docs/K6_EXPORT_FEATURE.md) | Mapping from diagram to k6 script |
| [src/backend/README.md](src/backend/README.md) | Backend projects, configuration, local setup |
| [src/frontend/system-design-playground/README.md](src/frontend/system-design-playground/README.md) | Frontend folder guide |
