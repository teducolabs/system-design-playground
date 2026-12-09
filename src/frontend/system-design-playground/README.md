# SysLab – Frontend

Light-themed architecture diagram editor + load simulation running in the browser.
Brand name, tagline, URL and logo paths live in `config/brand.ts`; see [docs/BRANDING.md](../../../docs/BRANDING.md).

```bash
npm install
npm run dev        # http://localhost:3000  (API: VITE_API_BASE_URL from .env.development / .env.production)
npm test           # vitest: engine, templates, catalog, compare, k6
npm run build
```

## Structure

| Folder | Contents |
|---|---|
| `diagram/model.ts` | Schema v2 (`Diagram`), React Flow ↔ Diagram conversion, legacy format parsing (`parseDiagram`) |
| `diagram/compare.ts` | Diffs two versions, runs the engine headless (`runHeadless`) |
| `simulation/` | 0.1 s time-step engine in a Web Worker |
| `stores/useDiagramStore.ts` | The diagram being edited; `getDiagram()` returns a Diagram v2 for saving / exporting |
| `stores/useLiveSimStore.ts` | Simulation state, injected faults, zone outage, open template |
| `stores/useDocumentStore.ts` | Open diagram (id, name), Save / Save version / restore, localStorage draft |
| `components/editor/` | Canvas, node cards, request/response edges, library, properties panel, control bar, charts, dialogs |
| `config/brand.ts`, `components/BrandLogo.tsx` | Brand constants and the logo mark / wordmark components |
| `utils/exportK6.ts` | Generates a k6 script from traffic sources – see `docs/K6_EXPORT_FEATURE.md` |

Data format: `docs/DATA_STRUCTURE.md`. Endpoint: `docs/API_DOCUMENTATION.md`.
