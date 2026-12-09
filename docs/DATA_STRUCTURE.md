# Cấu trúc dữ liệu: Diagram → Scenario → nội dung sơ đồ (schema v2)

## 1. Bảng trong PostgreSQL

| Bảng | Cột chính | Ghi chú |
|---|---|---|
| `Diagrams` | `Id`, `Name`, `Description`, `JsonData` (**jsonb**), `Version`, `OwnerId`, `CreatedBy`, `CreatedAt`, `UpdatedAt`, `IsDeleted` | Sơ đồ đang làm việc. `Version` tăng mỗi lần Save. |
| `Scenarios` | `Id`, `DiagramId` (FK), `ParentScenarioId`, `Name`, `VersionTag`, `ChangeLog`, `ContentJson` (**jsonb**), `IsSnapshot`, `CreatedAt` | Phiên bản chụp nhanh ("Save version"). Dùng để khôi phục và so sánh. |

Bảng `Runs` đã bỏ: mô phỏng chạy ở trình duyệt nên không còn lưu kết quả chạy trên server.

`JsonData` và `ContentJson` chứa **cùng một định dạng** – nội dung sơ đồ schema v2 dưới đây.
Server kiểm tra trước khi lưu (`DiagramContentValidator`): đúng `schemaVersion`, `kind` hợp lệ,
id node không trùng, cạnh trỏ tới node có thật, tối đa 500 node.

## 2. Nội dung sơ đồ (schema v2)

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

| Trường | Ý nghĩa |
|---|---|
| `kind` | Kiểu hành vi (21 giá trị, xem `src/shared/catalog/component-kinds.json`). **Engine mô phỏng chỉ dựa vào kind.** |
| `componentId` | Mục trong catalog (224 mục: AWS, GCP, Azure, open source…). Chỉ là nhãn + bộ giá trị mặc định. |
| `params` | Tham số số học theo schema của kind (`vcpu`, `queryMs`, `hitRatio`…). Không có trường tự do. |
| `zone` | `a` / `b` / `c` – dùng cho kịch bản zone outage. Không bắt buộc. |
| `edges[].weight` | Tỉ trọng chia tải khi một node nối tới nhiều node (mặc định 1). |
| `edges[].latencyMs` | Độ trễ mạng thêm trên kết nối (mặc định 0). |

Không lưu trong sơ đồ: lỗi chèn vào node (Kill / +latency / Fail %), zone đang sập, kịch bản tải, tốc độ –
đó là thí nghiệm của một lần chạy, không phải thiết kế.

## 3. Ánh xạ giữa các lớp

| Lớp | Kiểu |
|---|---|
| C# (`SystemDesign.Domain/Models/DiagramModels.cs`) | `DiagramContent(SchemaVersion, Nodes, Edges)`, `DiagramNode(Id, Kind, ComponentId, Label, Params, Zone?, Position?)`, `DiagramEdge(Id, Source, Target, Weight?, LatencyMs?)`, `Position(X, Y)` |
| TypeScript (`diagram/model.ts`) | `Diagram`, `DiagramNode`, `DiagramEdge` – trùng tên trường |
| React Flow (trong editor) | `FlowNode = Node<NodeData>` với `type: 'component'`, `FlowEdge = Edge<EdgeData>` với `type: 'flow'` |

Chuyển đổi duy nhất nằm ở `diagram/model.ts`: `toFlowNode` / `toFlowEdge` / `fromFlow`.
`useDiagramStore.getDiagram()` trả về `Diagram` để lưu, gửi AI, xuất JSON/k6.

`ComponentKind` (C#) phải khớp `component-kinds.json` – `ComponentCatalogTests` kiểm tra điều này.

## 4. Đọc dữ liệu cũ

`parseDiagram()` ở frontend nhận được:
- schema v2,
- định dạng cũ `{ metadata, nodes[{ metadata: { label, category, kind?, params? } }], edges[{ data }] }`,
- định dạng React Flow cũ `{ nodes[{ data }] }`,
- chuỗi JSON của bất kỳ dạng trên.

Node cũ không có `kind` được suy ra từ tên/công nghệ/category (`inferKind`). Lần Save tiếp theo ghi lại thành v2.
Server **không** nhận định dạng cũ khi ghi (validator từ chối) – chuyển đổi chỉ xảy ra ở frontend.

## 5. Luồng dữ liệu

```
Editor (React Flow) ── fromFlow ──► Diagram v2 ──► PUT /api/diagrams/{id}   (jsonData)
                                         │       └► POST /api/diagrams/{id}/scenarios (contentJson)
                                         ├──► POST /api/ai/*  (body = Diagram v2)
                                         ├──► Export JSON / k6
                                         └──► buildSimGraph ──► Web Worker (engine)

GET /api/diagrams/{id} ── jsonData ── parseDiagram ──► setDiagram ──► Editor
```
