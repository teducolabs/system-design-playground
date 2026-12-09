# API Documentation

There are no accounts. Every endpoint except `/health` requires the header `X-Guest-Id: guest-<uuid>` (the anonymous
id the browser keeps in `localStorage`) and only sees that guest's data; another guest's diagram answers 404.
Requests are rate limited per IP and per guest (429 with `Retry-After`). See [GUEST_ACCESS.md](GUEST_ACCESS.md).
Diagram content (`jsonData`, `contentJson`) is a **JSON string** of a schema v2 diagram – see [DATA_STRUCTURE.md](DATA_STRUCTURE.md).
The server rejects (400) content with an invalid schema, an unknown `kind`, duplicate node ids, or edges pointing to nonexistent nodes.

## Diagrams

| Method | Route | Description |
|---|---|---|
| GET | `/api/diagrams?search=` | The guest's diagrams (filtered by name if `search` is given) |
| POST | `/api/diagrams` | Create a diagram (max 100 per guest) |
| GET | `/api/diagrams/{id}` | Get one of the guest's diagrams |
| PUT | `/api/diagrams/{id}` | Update name, description, content; `version` increments by 1 |
| DELETE | `/api/diagrams/{id}` | Soft delete |

```http
POST /api/diagrams
Content-Type: application/json
X-Guest-Id: guest-3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b

{
  "name": "Checkout",
  "description": "ALB + 3 app servers + Redis + RDS",
  "jsonData": "{\"schemaVersion\":2,\"nodes\":[...],\"edges\":[...]}"
}
```

## Scenarios (versions)

| Method | Route | Description |
|---|---|---|
| GET | `/api/diagrams/{diagramId}/scenarios` | List versions of a diagram |
| POST | `/api/diagrams/{diagramId}/scenarios` | Snapshot a version (max 200 per diagram) |
| GET | `/api/scenarios/{id}` | Get a version |
| PUT | `/api/scenarios/{id}` | Edit name, content, change log |

```http
POST /api/diagrams/{diagramId}/scenarios
Content-Type: application/json
X-Guest-Id: guest-3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b

{
  "name": "Added Redis cache",
  "versionTag": "v1.1",
  "changeLog": "Cache-aside in front of RDS",
  "contentJson": "{\"schemaVersion\":2,...}",
  "isSnapshot": true
}
```

Comparing two versions happens in the frontend (`/compare?scenario1=&scenario2=`); there is no dedicated endpoint.


## Removed

`/api/simulation/*`, `/api/metrics/*`, `/api/comparison/*`, `/api/runs/*` – simulation, metrics, and comparison run in the browser.
`/api/ai/*` – AI features were removed.
`/api/auth/*`, `/api/resources/*` – accounts, sign-in and JWT were removed; guests are anonymous.

## OpenAPI

In the Development environment: `/openapi/v1.json` and Scalar UI at `/scalar/v1`.
