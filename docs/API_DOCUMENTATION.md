# API Documentation

Mọi endpoint (trừ đăng nhập/đăng ký) cần header `Authorization: Bearer <jwt>`.
Nội dung sơ đồ (`jsonData`, `contentJson`) là **chuỗi JSON** của sơ đồ schema v2 – xem [DATA_STRUCTURE.md](DATA_STRUCTURE.md).
Server từ chối (400) nội dung sai schema, `kind` lạ, id node trùng hoặc cạnh trỏ tới node không tồn tại.

## Diagrams

| Method | Route | Mô tả |
|---|---|---|
| GET | `/api/diagrams?search=` | Sơ đồ của người dùng hiện tại (lọc theo tên nếu có `search`) |
| POST | `/api/diagrams` | Tạo sơ đồ |
| GET | `/api/diagrams/{id}` | Lấy một sơ đồ (chỉ chủ sở hữu) |
| PUT | `/api/diagrams/{id}` | Cập nhật tên, mô tả, nội dung; `version` tăng 1 |
| DELETE | `/api/diagrams/{id}` | Xoá mềm |

```http
POST /api/diagrams
Content-Type: application/json

{
  "name": "Checkout",
  "description": "ALB + 3 app servers + Redis + RDS",
  "jsonData": "{\"schemaVersion\":2,\"nodes\":[...],\"edges\":[...]}"
}
```

## Scenarios (phiên bản)

| Method | Route | Mô tả |
|---|---|---|
| GET | `/api/diagrams/{diagramId}/scenarios` | Danh sách phiên bản của sơ đồ |
| POST | `/api/diagrams/{diagramId}/scenarios` | Chụp nhanh một phiên bản |
| GET | `/api/scenarios/{id}` | Lấy một phiên bản |
| PUT | `/api/scenarios/{id}` | Sửa tên, nội dung, change log |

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

So sánh hai phiên bản thực hiện ở frontend (`/compare?scenario1=&scenario2=`), không có endpoint riêng.

## AI

Body là sơ đồ schema v2 (đối tượng JSON, không phải chuỗi). Backend dựng prompt bằng `PromptBuilder`
(nguồn tải, thành phần + tham số, luồng request, nhận xét cấu trúc) rồi gọi mô hình qua Semantic Kernel.

| Method | Route | Body | Trả về |
|---|---|---|---|
| POST | `/api/ai/analyze-architecture` | `Diagram` | `{ analysis }` |
| POST | `/api/ai/suggest-performance` | `Diagram` | `{ suggestions }` |
| POST | `/api/ai/detect-security-issues` | `Diagram` | `{ securityReport }` |
| POST | `/api/ai/compare-patterns` | `Diagram` | `{ comparison }` |
| POST | `/api/ai/generate-documentation` | `{ diagramData: Diagram, projectName }` | `{ documentation }` |
| POST | `/api/ai/estimate-cost` | `{ diagramData: Diagram, expectedTrafficPerDay }` | `{ costEstimate }` |
| POST | `/api/ai/chat` | `{ userPrompt, systemPrompt? }` | `{ question, answer }` |

## Đã bỏ

`/api/simulation/*`, `/api/metrics/*`, `/api/comparison/*`, `/api/runs/*` – mô phỏng, số liệu và so sánh chạy ở trình duyệt.

## OpenAPI

Ở môi trường Development: `/openapi/v1.json` và Scalar UI tại `/scalar/v1`.
