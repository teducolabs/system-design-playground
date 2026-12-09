# PromptBuilder – dựng mô tả sơ đồ cho AI

`SystemDesign.Application/Services/PromptBuilder.cs` chuyển sơ đồ schema v2 (`DiagramContent`) thành văn bản
gửi kèm system prompt tới mô hình. Mục tiêu: mô hình đọc đúng vai trò từng thành phần (theo `kind`, không đoán theo tên
sản phẩm) và có sẵn các nhận xét cấu trúc tính được bằng code.

## Cấu trúc đầu ra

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

## Nhận xét cấu trúc (`StructuralNotes`)

| Nhận xét | Cách tính |
|---|---|
| Điểm lỗi đơn | Node kind `server`, `worker`, `relationalDb` (không có `readReplicas`), `documentDb` nằm trên đường đi từ một traffic source |
| Không nhận tải | Node (trừ source) không đi tới được từ source nào |
| Zone | Không gán / dồn một zone / trải nhiều zone |
| Cache | Không có `cache` hoặc `cdn` |

Kết nối từ `queue`, `pubSub`, `eventStream` được đánh dấu `async`.

## Endpoint dùng PromptBuilder

`/api/ai/analyze-architecture`, `suggest-performance`, `detect-security-issues`, `compare-patterns`,
`generate-documentation`, `estimate-cost` – xem [API_DOCUMENTATION.md](API_DOCUMENTATION.md).

Test: `SystemDesign.Tests/Services/PromptBuilderTests.cs`.
