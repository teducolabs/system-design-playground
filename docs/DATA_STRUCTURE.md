# Data Structure: Diagram → Scenario → diagram content (schema v2)

## 1. PostgreSQL tables

| Table | Main columns | Notes |
|---|---|---|
| `Diagrams` | `Id`, `Name`, `Description`, `JsonData` (**jsonb**), `Version`, `OwnerId` (anonymous guest id), `CreatedAt`, `UpdatedAt`, `IsDeleted` | The working diagram. `Version` increments on every Save. |
| `Scenarios` | `Id`, `DiagramId` (FK), `ParentScenarioId`, `Name`, `VersionTag`, `ChangeLog`, `ContentJson` (**jsonb**), `IsSnapshot`, `CreatedAt` | Snapshot versions ("Save version"). Used for restoring and comparing. |
| `GuestActivities` | `OwnerId` (PK, guest id), `LastSeenAt`, `IsPersistent` | Last activity of each anonymous guest, for the cleanup of abandoned data (see [GUEST_ACCESS.md](GUEST_ACCESS.md)). |

The `Runs` table was removed: the simulation runs in the browser, so run results are no longer stored on the server.

`JsonData` and `ContentJson` hold **the same format** – the schema v2 diagram content below.
The server validates before saving (`DiagramContentValidator`): correct `schemaVersion`, valid `kind`,
unique node ids, edges pointing to existing nodes, at most 500 nodes.

## 2. Diagram content (schema v2)

```json
{
  "schemaVersion": 2,
  "nodes": [
    {
      "id": "server",
      "kind": "server",
      "componentId": "aws-ec2",
      "label": "API server",
      "params": { "vcpu": 4, "cpuMsPerRequest": 20, "ramGb": 8, "baseMemoryMb": 1024, "memoryMbPerRequest": 4, "maxQueued": 2000, "autoRestartSec": 0 },
      "zone": "a",
      "position": { "x": 760, "y": 0 }
    }
  ],
  "edges": [
    { "id": "router->server", "source": "router", "target": "server", "weight": 1, "latencyMs": 2 }
  ]
}
```

| Field | Meaning |
|---|---|
| `kind` | Behavior type (21 values, see `src/shared/catalog/component-kinds.json`). **The simulation engine relies only on kind.** |
| `componentId` | Catalog entry (224 entries: AWS, GCP, Azure, open source…). Only a label + a set of default values. |
| `params` | Numeric parameters per the kind's schema (`vcpu`, `queryMs`, `hitRatio`…). No free-form fields. |
| `zone` | `a` / `b` / `c` – used for zone outage scenarios. Optional. |
| `edges[].weight` | Load-split weight when a node connects to multiple nodes (default 1). |
| `edges[].latencyMs` | Extra network latency on the connection (default 0). |
| `edges[].timeoutMs` | The caller gives up after this many ms (0 or missing = no timeout). |
| `edges[].retries` | Extra attempts after a failure or timeout, 0–5 (default 0). |
| `edges[].backoffMs` | Wait before the first retry, doubled on each attempt (default 100). |
| `edges[].breakerErrorPct` | Circuit breaker opens above this failure % (0 or missing = no breaker). |
| `edges[].breakerOpenSec` | How long the breaker stays open before a trial (default 10). |

Edge fields equal to their default are not written, so old diagrams and diagrams without policies stay unchanged.

Not stored in the diagram: faults injected into nodes (Kill / +latency / Fail %), zones currently down, load scenario, speed –
those are experiments for a single run, not part of the design.

## 3. Mapping between layers

| Layer | Type |
|---|---|
| C# (`SystemDesign.Domain/Models/DiagramModels.cs`) | `DiagramContent(SchemaVersion, Nodes, Edges)`, `DiagramNode(Id, Kind, ComponentId, Label, Params, Zone?, Position?)`, `DiagramEdge(Id, Source, Target, Weight?, LatencyMs?)`, `Position(X, Y)` |
| TypeScript (`diagram/model.ts`) | `Diagram`, `DiagramNode`, `DiagramEdge` – same field names |
| React Flow (in the editor) | `FlowNode = Node<NodeData>` with `type: 'component'`, `FlowEdge = Edge<EdgeData>` with `type: 'flow'` |

The only conversion lives in `diagram/model.ts`: `toFlowNode` / `toFlowEdge` / `fromFlow`.
`useDiagramStore.getDiagram()` returns a `Diagram` for saving and exporting JSON.

`ComponentKind` (C#) must match `component-kinds.json` – `ComponentCatalogTests` verifies this.

## 4. Reading legacy data

`parseDiagram()` in the frontend accepts:
- schema v2,
- the old format `{ metadata, nodes[{ metadata: { label, category, kind?, params? } }], edges[{ data }] }`,
- the old React Flow format `{ nodes[{ data }] }`,
- a JSON string of any of the above.

Legacy nodes without `kind` have it inferred from name/technology/category (`inferKind`). The next Save rewrites them as v2.
The server does **not** accept legacy formats on write (the validator rejects them) – conversion happens only in the frontend.

## 5. Data flow

```
Editor (React Flow) ── fromFlow ──► Diagram v2 ──► PUT /api/diagrams/{id}   (jsonData)
                                         │       └► POST /api/diagrams/{id}/scenarios (contentJson)
                                         ├──► Export JSON
                                         └──► buildSimGraph ──► Web Worker (engine)

GET /api/diagrams/{id} ── jsonData ── parseDiagram ──► setDiagram ──► Editor
```
