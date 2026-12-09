# System Design Playground – Frontend

Editor sơ đồ kiến trúc nền sáng + mô phỏng tải chạy trong trình duyệt.

```bash
npm install
npm run dev        # http://localhost:5173  (API: VITE_API_BASE_URL, mặc định https://localhost:7074)
npm test           # vitest: engine, templates, catalog, compare, k6
npm run build
```

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `diagram/model.ts` | Schema v2 (`Diagram`), chuyển đổi React Flow ↔ Diagram, đọc định dạng cũ (`parseDiagram`) |
| `diagram/compare.ts` | Diff hai phiên bản, chạy engine không giao diện (`runHeadless`) |
| `simulation/` | Engine theo bước 0,1 s trong Web Worker |
| `stores/useDiagramStore.ts` | Sơ đồ đang sửa; `getDiagram()` trả về Diagram v2 để lưu / gửi AI / xuất |
| `stores/useLiveSimStore.ts` | Trạng thái mô phỏng, lỗi chèn, zone outage, template đang mở |
| `stores/useDocumentStore.ts` | Sơ đồ đang mở (id, tên), Save / Save version / khôi phục, bản nháp localStorage |
| `components/editor/` | Canvas, thẻ node, cạnh request/response, thư viện, panel thuộc tính, thanh điều khiển, biểu đồ, hộp thoại |
| `utils/exportK6.ts` | Sinh script k6 từ traffic source – xem `docs/K6_EXPORT_FEATURE.md` |

## Gọi AI

```ts
import { aiApi } from '@/services/ai.service';
import { useDiagramStore } from '@/stores/useDiagramStore';

const diagram = useDiagramStore.getState().getDiagram(); // schema v2, gửi nguyên
const { analysis } = await aiApi.analyzeArchitecture(diagram);
```

Định dạng dữ liệu: `docs/DATA_STRUCTURE.md`. Endpoint: `docs/API_DOCUMENTATION.md`.
