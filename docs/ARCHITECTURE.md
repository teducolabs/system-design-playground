# System Design Playground – Kiến trúc

## Tổng quan

Người dùng vẽ kiến trúc từ 224 thành phần (AWS, GCP, Azure, open source…), bấm **Run** và xem hệ thống
chịu tải theo thời gian thực: request/response chạy trên từng kết nối, CPU/bộ nhớ/hàng đợi của từng node,
p50/p95/p99, lỗi, crash và tự khởi động lại. Có kịch bản tải, chèn lỗi, zone outage và 9 template có bài học.

**Mô phỏng chạy hoàn toàn trong trình duyệt** (Web Worker). Backend chỉ lo tài khoản, lưu sơ đồ/phiên bản và gọi AI.

## Frontend (`src/frontend/system-design-playground`)

| Thư mục | Nội dung |
|---|---|
| `catalog/` | Đọc `src/shared/catalog/*.json`: 21 kind (schema tham số) và 224 mục catalog |
| `diagram/model.ts` | Schema v2, chuyển đổi React Flow ↔ Diagram, đọc định dạng cũ, sơ đồ khởi đầu |
| `diagram/compare.ts` | Diff hai phiên bản + chạy engine không giao diện để so số liệu |
| `simulation/` | Engine theo bước thời gian 0,1 s (`engine.ts`), mô hình hàng đợi (`models.ts`), kịch bản tải, worker |
| `stores/` | `useDiagramStore` (sơ đồ), `useLiveSimStore` (mô phỏng, lỗi chèn, template), `useDocumentStore` (đang mở sơ đồ nào, lưu, bản nháp) |
| `components/editor/` | Editor nền sáng: canvas, thẻ node, cạnh request/response, thư viện, panel thuộc tính, thanh điều khiển, biểu đồ, hộp thoại |
| `templates/` | 9 kiến trúc mẫu kèm kịch bản sự cố và bài học |
| `pages/` | Editor (toàn màn hình), Projects, Compare, Settings, Login |

### Editor

- **Thư viện** (trái): tìm kiếm (`/`), lọc theo nhóm, kéo thả hoặc bấm đúp để thêm; tab Templates.
- **Thanh mô phỏng** (trên): Run/Pause (`Space`), đặt lại, tốc độ 0,1×–60×, kịch bản tải, xuất PNG, sự kiện, cài đặt (seed, dừng ở crash đầu, zone outage).
- **Thanh dự án** (trên phải): tên sơ đồ, trạng thái lưu, Save (`Ctrl+S`), AI, menu (Save version, Version history, Export/Import JSON, Export k6), tài khoản.
- **Panel phải**: thuộc tính node (tham số theo kind, chèn lỗi, zone) hoặc thẻ bài học của template.
- **Thanh số liệu** (dưới): thời gian mô phỏng, throughput, p50/p95/p99, lỗi, in-flight; mở rộng để xem biểu đồ.

### Lưu trữ

- Chưa lưu lên server: bản nháp tự lưu vào `localStorage` (`sdp.scratch.v2`).
- Đã lưu (`/editor?id=…`): chỉ ghi khi bấm Save; đóng tab khi còn thay đổi sẽ được cảnh báo.
- Phiên bản: chụp nhanh nội dung vào `Scenarios`; khôi phục chỉ nạp vào canvas, phải Save để ghi đè.
- So sánh (`/compare?scenario1=…&scenario2=…`): diff cấu trúc + chạy cả hai 60 s mô phỏng với cùng seed và kịch bản.

## Backend (`src/backend`)

Clean Architecture, .NET 10, Minimal API, MediatR, EF Core + PostgreSQL (nội dung sơ đồ là `jsonb`), ASP.NET Identity + JWT, Semantic Kernel cho AI.

```
SystemDesign.Api            Endpoints: auth, diagrams, scenarios, ai
SystemDesign.Application    Commands/Queries (MediatR), DTO, PromptBuilder, DiagramContentValidator
SystemDesign.Domain         Entities (Diagram, Scenario, ApplicationUser), ComponentKind, DiagramContent (schema v2)
SystemDesign.Infrastructure DbContext, cấu hình jsonb, repository, AIService
SystemDesign.Tests          Catalog đồng bộ với enum, round-trip JSON, PromptBuilder
```

Đã bỏ: `SimulationEngine.cs`, `MetricsCalculatorService`, `ComparisonService`, thực thể `Run` và các endpoint
`/api/simulation`, `/api/metrics`, `/api/comparison`, `/api/runs`. Engine cũ treo khi sơ đồ có vòng và tính
bottleneck sai; engine mới ở frontend thay thế hoàn toàn.

## Dữ liệu dùng chung

`src/shared/catalog/` là nguồn duy nhất cho kind và catalog:
- frontend import trực tiếp (Vite `fs.allow`),
- backend có enum `ComponentKind` khớp từng giá trị, được test kiểm tra.

## Tech stack

React 19, Vite 6, React Flow 11, Zustand 5, Recharts 3, Tailwind (CDN), Vitest · .NET 10, EF Core 10, Npgsql, MediatR, Semantic Kernel, xUnit, FluentAssertions.
