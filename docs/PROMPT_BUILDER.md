# PromptBuilder – describing the diagram for AI

`SystemDesign.Application/Services/PromptBuilder.cs` converts a schema v2 diagram (`DiagramContent`) into text
sent along with the system prompt to the model. Goal: the model correctly understands each component's role (by `kind`, not guessed from the
product name) and has structural observations computed in code available up front.

## Output structure

```
=== SYSTEM ARCHITECTURE ===
Components: 5, connections: 3

--- LOAD ---
- Users: 250 req/s from 100 concurrent users, client timeout 30000 ms -> ALB

--- COMPONENTS ---
- ALB [lb]: load balancer (splits traffic across targets); product: aws-alb, zone A
  params: maxConnections=5000, overheadMs=1
- App server [app]: single server / VM / container; product: aws-ec2, zone A
  params: cpuMsPerRequest=12.5, vcpu=2
...

--- REQUEST FLOW ---
- Users -> ALB
- ALB -> App server (+2 ms network)
- Orders queue -> Worker (async)

--- STRUCTURAL NOTES ---
- Single-instance components on the request path (no redundancy): App server, Postgres
- Components that receive no traffic from any source: Report worker
- All zoned components are in zone A - a zone outage takes them all down.
- There is no cache or CDN.
```

## Structural notes (`StructuralNotes`)

| Note | How it is computed |
|---|---|
| Single point of failure | Nodes of kind `server`, `worker`, `relationalDb` (without `readReplicas`), `documentDb` on a path from a traffic source |
| Receives no traffic | Nodes (other than sources) not reachable from any source |
| Zone | Not assigned / all in one zone / spread across zones |
| Cache | No `cache` or `cdn` |

Connections from `queue`, `pubSub`, `eventStream` are marked `async`.

## Endpoints using PromptBuilder

`/api/ai/analyze-architecture`, `suggest-performance`, `detect-security-issues`, `compare-patterns`,
`generate-documentation`, `estimate-cost` – see [API_DOCUMENTATION.md](API_DOCUMENTATION.md).

Test: `SystemDesign.Tests/Services/PromptBuilderTests.cs`.
