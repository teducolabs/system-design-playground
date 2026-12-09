# API Documentation

Every endpoint (except login/register) requires the header `Authorization: Bearer <jwt>`.
Diagram content (`jsonData`, `contentJson`) is a **JSON string** of a schema v2 diagram – see [DATA_STRUCTURE.md](DATA_STRUCTURE.md).
The server rejects (400) content with an invalid schema, an unknown `kind`, duplicate node ids, or edges pointing to nonexistent nodes.

## Diagrams

| Method | Route | Description |
|---|---|---|
| GET | `/api/diagrams?search=` | Diagrams of the current user (filtered by name if `search` is given) |
| POST | `/api/diagrams` | Create a diagram |
| GET | `/api/diagrams/{id}` | Get a diagram (owner only) |
| PUT | `/api/diagrams/{id}` | Update name, description, content; `version` increments by 1 |
| DELETE | `/api/diagrams/{id}` | Soft delete |

```http
POST /api/diagrams
Content-Type: application/json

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
| POST | `/api/diagrams/{diagramId}/scenarios` | Snapshot a version |
| GET | `/api/scenarios/{id}` | Get a version |
| PUT | `/api/scenarios/{id}` | Edit name, content, change log |

```http
POST /api/diagrams/{diagramId}/scenarios
Content-Type: application/json

{
  "name": "Added Redis cache",
  "versionTag": "v1.1",
  "changeLog": "Cache-aside in front of RDS",
  "contentJson": "{\"schemaVersion\":2,...}",
  "isSnapshot": true
}
```

Comparing two versions happens in the frontend (`/compare?scenario1=&scenario2=`); there is no dedicated endpoint.

## AI

The body is a schema v2 diagram (a JSON object, not a string). The backend builds the prompt with `PromptBuilder`
(load sources, components + parameters, request flow, structural observations) and then calls the model via Semantic Kernel.

| Method | Route | Body | Returns |
|---|---|---|---|
| POST | `/api/ai/analyze-architecture` | `Diagram` | `{ analysis }` |
| POST | `/api/ai/suggest-performance` | `Diagram` | `{ suggestions }` |
| POST | `/api/ai/detect-security-issues` | `Diagram` | `{ securityReport }` |
| POST | `/api/ai/compare-patterns` | `Diagram` | `{ comparison }` |
| POST | `/api/ai/generate-documentation` | `{ diagramData: Diagram, projectName }` | `{ documentation }` |
| POST | `/api/ai/estimate-cost` | `{ diagramData: Diagram, expectedTrafficPerDay }` | `{ costEstimate }` |
| POST | `/api/ai/chat` | `{ userPrompt, systemPrompt? }` | `{ question, answer }` |

## Removed

`/api/simulation/*`, `/api/metrics/*`, `/api/comparison/*`, `/api/runs/*` – simulation, metrics, and comparison run in the browser.

## OpenAPI

In the Development environment: `/openapi/v1.json` and Scalar UI at `/scalar/v1`.
