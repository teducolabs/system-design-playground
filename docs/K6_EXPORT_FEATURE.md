# k6 Script Export

The menu **⋯ → Export k6 load test** generates `load-test.js` from the currently open diagram (`utils/exportK6.ts`).

## Mapping

| Diagram | k6 |
|---|---|
| Each *traffic source → first component* connection | One scenario, `exec: hit` |
| The source's `requestsPerSecond` (split evenly if the source connects to several targets) | `rate` of the arrival-rate executor |
| The source's `users` | `maxVUs` – load is closed-loop, as in the simulation |
| The source's `timeoutMs` | `http.get` timeout |
| The selected load scenario (Baseline / Morning ramp / Flash crowd / Ramp then spike) | Baseline → `constant-arrival-rate`; other scenarios → `ramping-arrival-rate`, one 10 s stage per scenario multiplier |
| p95 from a 30 s simulation at baseline load × 1.5 | threshold `http_req_duration: p(95)<…` |
| — | threshold `http_req_failed: rate<0.01` |

## Running

```bash
# One URL for every entry
k6 run -e BASE_URL=https://staging.example.com load-test.js

# Or a separate URL per entry (variable names are printed at the top of the file, e.g. URL_ALB)
k6 run -e URL_ALB=https://staging.example.com/api/products load-test.js
```

## Limitations

- Only `GET` requests are generated; the diagram does not describe methods, paths, or payloads.
- The p95 threshold comes from the model, not real measurements – treat it as a starting point and tune it after the first run.
- Export fails if no traffic source is connected to any component.

Test: `utils/exportK6.test.ts` (vitest).
