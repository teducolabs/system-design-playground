# SysLab – Architecture

## Overview

Users draw an architecture from 224 components (AWS, GCP, Azure, open source…), press **Run**, and watch the system
handle load in real time: requests/responses flowing over each connection, CPU/memory/queue per node,
p50/p95/p99, errors, crashes, and auto-restarts. It includes load scenarios, fault injection, zone outages, retries and circuit breakers, cost estimates, and 12 templates with lessons.

**The simulation runs entirely in the browser** (Web Worker). The backend only handles accounts, and saving diagrams/versions.

## Frontend (`src/frontend/system-design-playground`)

| Folder | Contents |
|---|---|
| `catalog/` | Reads `src/shared/catalog/*.json`: 21 kinds (parameter schemas) and 224 catalog entries |
| `diagram/model.ts` | Schema v2, React Flow ↔ Diagram conversion, legacy format parsing, starter diagram |
| `diagram/compare.ts` | Diffs two versions + runs the engine headless to compare metrics |
| `simulation/` | 0.1 s time-step engine (`engine.ts`), queueing models (`models.ts`), load scenarios, worker |
| `stores/` | `useDiagramStore` (diagram), `useLiveSimStore` (simulation, injected faults, templates), `useDocumentStore` (which diagram is open, saving, drafts) |
| `components/editor/` | Light-themed editor: canvas, node cards, request/response edges, library, properties panel, control bar, charts, dialogs |
| `templates/` | 12 sample architectures with incident scenarios and lessons (`tedushop`, `flash-sale` and `retry-storm` match the TEDU-70 course labs) |
| `pages/` | Landing (public home), Editor (full screen), Projects, Compare, Settings |

### Editor

- **Library** (left): search (`/`), filter by group, drag and drop or double-click to add; Templates tab.
- **Simulation bar** (top): Run/Pause (`Space`), reset, speed 0.1×–60×, load scenario, PNG export, events, settings (seed, stop on first crash, zone outage).
- **Project bar** (top right): diagram name, save status, Save (`Ctrl+S`), menu (Save version, Version history, Export/Import JSON), account.
- **Right panel**: node properties (per-kind parameters, fault injection, cost and health, zone), connection properties when an edge is clicked, or the template's lesson card. Fault injection: Kill, +200 ms latency, Fail 10% on any node, Poison 5% on queues, and Flush cache on caches and CDNs while the simulation runs.
- **Connection panel**: weight and latency; for synchronous calls also timeout, retries with exponential backoff, and a circuit breaker (opens above a failure %, stays open N s, then lets 10% through as a trial). Live: req/s, retries/s, circuit state, calls failed fast.
- **Metrics bar** (bottom): simulation time, throughput, p50/p95/p99, errors, in-flight, estimated cost per month; expand to see charts.

### Models added for TEDU-70

| Model | How it works |
|---|---|
| Retries and timeout (`engine.ts` `callOutcome`) | An attempt fails if the target errors or its latency passes the timeout (exponential tail). Retries multiply the calls the target receives, so an overloaded target gets slower and fails more: a retry storm. |
| Circuit breaker (`updateCircuits`) | Closed → open when the smoothed failure rate passes the threshold (needs at least 1 call/s); open → half-open after the set time; half-open sends 10% for 3 s and closes or reopens. |
| Load balancer algorithm | Round robin splits by weight; least connections shifts traffic away from the slower target (share ∝ weight / latency, smoothed). |
| Rate limit with burst (API gateway) | Token bucket: `rateLimitPerSecond` refill, `burst` capacity. Burst 0 keeps the old hard cap. |
| Dead-letter queue (queue) | Failed messages become visible again after the visibility timeout; after `maxReceiveCount` receives they go to the DLQ (0 = retry forever). |
| Replica lag (relational DB with read replicas) | Lag grows as the primary saturates; a read is stale when it lands on a replica within `readAfterWriteMs` of a write and the replica has not caught up. |
| Cost (`simulation/cost.ts`) | Fixed capacity (vCPU, RAM, nodes) plus usage (per million requests or messages) at rough list prices in USD. For comparing designs, not a quote. |

### Persistence

- Not yet saved to the server: the draft auto-saves to `localStorage` (`sdp.scratch.v2`).
- Saved (`/editor?id=…`): written only when Save is pressed; closing the tab with unsaved changes shows a warning.
- Versions: snapshot the content into `Scenarios`; restoring only loads it into the canvas – you must Save to overwrite.
- Compare (`/compare?scenario1=…&scenario2=…`): structural diff + runs both for 60 s of simulation with the same seed and scenario.

## Backend (`src/backend`)

Clean Architecture, .NET 10, Minimal API, MediatR, EF Core + PostgreSQL (diagram content stored as `jsonb`), Redis rate limiting. No accounts: data is owned by an anonymous guest id (see [GUEST_ACCESS.md](GUEST_ACCESS.md)).

```
SystemDesign.Api            Endpoints: diagrams, scenarios; guest id, Redis rate limiting
SystemDesign.Application    Commands/Queries (MediatR), DTO, DiagramContentValidator
SystemDesign.Domain         Entities (Diagram, Scenario, ApplicationUser), ComponentKind, DiagramContent (schema v2)
SystemDesign.Infrastructure DbContext, jsonb configuration, repository
SystemDesign.Tests          Catalog in sync with the ComponentKind enum
```

Removed: `SimulationEngine.cs`, `MetricsCalculatorService`, `ComparisonService`, the `Run` entity, and the endpoints
`/api/simulation`, `/api/metrics`, `/api/comparison`, `/api/runs`. The old engine hung on diagrams with cycles and computed
bottlenecks incorrectly; the new frontend engine replaces it completely.

## Shared data

`src/shared/catalog/` is the single source of truth for kinds and the catalog:
- the frontend imports it directly (Vite `fs.allow`),
- the backend has a `ComponentKind` enum matching each value, verified by tests.

## Tech stack

React 19, Vite 6, React Flow 11, Zustand 5, Recharts 3, Tailwind (CDN), Vitest · .NET 10, EF Core 10, Npgsql, MediatR, xUnit, FluentAssertions.
