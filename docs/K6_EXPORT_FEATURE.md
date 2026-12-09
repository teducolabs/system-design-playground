# Xuất script k6

Menu **⋯ → Export k6 load test** sinh `load-test.js` từ sơ đồ đang mở (`utils/exportK6.ts`).

## Cách ánh xạ

| Sơ đồ | k6 |
|---|---|
| Mỗi kết nối *traffic source → thành phần đầu tiên* | Một scenario, `exec: hit` |
| `requestsPerSecond` của source (chia đều nếu source nối nhiều nơi) | `rate` của arrival-rate executor |
| `users` của source | `maxVUs` – tải là vòng kín như trong mô phỏng |
| `timeoutMs` của source | timeout của `http.get` |
| Kịch bản tải đang chọn (Baseline / Morning ramp / Flash crowd / Ramp then spike) | Baseline → `constant-arrival-rate`; kịch bản khác → `ramping-arrival-rate`, mỗi stage 10 s theo hệ số của kịch bản |
| p95 mô phỏng 30 s ở tải cơ bản × 1,5 | threshold `http_req_duration: p(95)<…` |
| — | threshold `http_req_failed: rate<0.01` |

## Chạy

```bash
# Một URL cho mọi entry
k6 run -e BASE_URL=https://staging.example.com load-test.js

# Hoặc URL riêng cho từng entry (tên biến in ở đầu file, ví dụ URL_ALB)
k6 run -e URL_ALB=https://staging.example.com/api/products load-test.js
```

## Giới hạn

- Chỉ sinh request `GET`; sơ đồ không mô tả method, path hay payload.
- Ngưỡng p95 lấy từ mô hình, không phải đo thật – coi là điểm khởi đầu, chỉnh sau lần chạy đầu tiên.
- Không có traffic source nối vào thành phần nào thì không xuất được.

Test: `utils/exportK6.test.ts` (vitest).
