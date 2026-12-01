# RESQ AI — Hackathon Evaluation Evidence (`PROMPTWARS × TECHSPARK`)

This document summarizes how **RESQ AI** addresses the six evaluation parameters using verified code, configuration, and observed test results. No fabricated test results or self-assigned scores are included.

---

## 1. Code Quality
- **Stack Compliance:** Pure HTML5 (`index.html`), CSS3 (`css/style.css`, `css/dashboard.css`, `css/responsive.css`), and Vanilla JavaScript ES modules (`js/*.js`) with zero frontend frameworks (no Next.js, React, Vite, or JSX/TSX).
- **Modular Separation:**
  - Frontend views split into focused single-responsibility modules: `dashboard.js`, `upload.js`, `analysis.js`, `agents.js`, `map.js`, `planner.js`, `reports.js`, `state.js`, `utils.js`, and `api-client.js`.
  - Backend logic split into reusable server libraries (`lib/validation.js`, `lib/gemini.js`, `lib/yolo.js`, `lib/geospatial.js`, `lib/orchestrator.js`, `lib/supabase.js`) and Vercel-compatible serverless functions (`api/health.js`, `api/incidents.js`, `api/upload.js`, `api/analyze.js`, `api/agents.js`, `api/plans.js`, `api/export.js`).
- **Maintainability:** Centralized validation, escaping, and error handling across backend and frontend.

## 2. Security
- **Zero Client-Side Secrets:** `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are read strictly on the server inside `lib/gemini.js` and `lib/supabase.js`.
- **Automated Leak Check:** `scripts/build-check.js` scans all frontend files (`index.html`, `js/*`, `css/*`) for secret patterns and environment key references during `npm run build`.
- **Static Isolation:** `scripts/dev-server.js` blocks browser requests to `/lib/`, `/api/_*`, `/supabase/`, `/tests/`, `/scripts/`, `/inference-service/`, and dotfiles (`/.env`).
- **Input & Upload Validation:** `lib/validation.js` enforces MIME-type whitelisting, file size caps (10 MB images, 50 MB videos), WGS84 coordinate bounds, and CSV formula-injection neutralization (`escapeCsvField`).
- **Optional Bearer Auth:** `checkApiAuthorization` protects write/analysis endpoints when `RESQ_API_TOKEN` is configured.
- **Database Security:** `supabase/schema.sql` enables Row Level Security (`ENABLE ROW LEVEL SECURITY`) on all 12 tables and restricts write/log policies to authenticated roles or server-side service role.
- **Security Headers:** `vercel.json` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Cache-Control: no-store` on `/api/*`.

## 3. Efficiency
- **Minimal Dependencies:** Only 3 runtime Node packages (`@google/genai`, `@supabase/supabase-js`, `dotenv`) and `vitest` for testing.
- **Serverless Boundaries:** Heavy PyTorch/YOLO inference is decoupled into `inference-service/main.py` rather than bundled into Vercel Serverless Functions.
- **Structured JSON & Timeouts:** Gemini requests use `responseMimeType: 'application/json'`, low temperature (`0.2`), and explicit `AbortController` timeouts (25s Gemini, 15s YOLO, 3s health checks) to prevent hung functions.
- **Database Indexing:** `supabase/schema.sql` includes B-tree indexes on foreign keys/status fields and PostGIS `GIST` spatial indexes on `location_geom`, `geom`, and `zone_polygon`.

## 4. Testing
Executed via `npm test` (`vitest run`) and `npm run build`:
- `tests/validation.test.js` — 6 tests (incident input, missing GPS, out-of-bounds coordinates, MIME/size limits, Gemini JSON normalization & structural safety caveat).
- `tests/risk-scoring.test.js` — 3 tests (prototype risk threshold boundaries 0–29, 30–59, 60–79, 80–100, invalid score errors, explainable factor breakdown).
- `tests/exports.test.js` — 2 tests (GeoJSON skipping unverified detections, CSV export with blank unverified lat/lon and formula neutralization).
- `tests/geospatial.test.js` — 4 tests (missing camera geometry refusal, nadir UAV pinhole projection, missing GPS facility lookup, Haversine distance).
- `tests/gemini-mock.test.js` — 2 tests (mocked `@google/genai` structured JSON parsing and explicit failure on malformed JSON).
- `tests/orchestrator.test.js` — 1 test (end-to-end 5-agent structured JSON pipeline and human approval requirement).
- `tests/api.test.js` — 4 tests (`/api/health` non-leaking check, `401` unauthorized block, `503` honest failure when `GEMINI_API_KEY` is missing, `/api/export` GeoJSON output).
- **Observed Result:** 7 test files passed, 22 of 22 tests passed; `npm run build` passed.

## 5. Accessibility
- Semantic HTML5 landmarks (`<aside>`, `<header>`, `<main>`, `<section>`, `<nav>`) and single `<h1>`–`<h3>` heading hierarchy in `index.html`.
- Skip-to-content link (`.skip-link`), visible `:focus-visible` outlines, and `prefers-reduced-motion` support in `css/style.css`.
- Keyboard-accessible drag-and-drop zone (`tabindex="0"`, `role="button"`, Enter/Space handlers) in `js/upload.js`.
- `aria-current="page"` navigation states, `aria-live="polite"` view announcements, `role="progressbar"` upload meter, and high-contrast dark navy color palette.
- Responsive tablet and mobile drawer navigation in `css/responsive.css`.

## 6. Problem Statement Alignment
- **Multisource Data & Geolocation:** Supports before/after images, video upload validation, JPEG EXIF GPS parsing (`extractExifGpsFromFile`), manual MapLibre coordinate picking, and UAV telemetry (`altitude`, `FOV`, `pitch`, `yaw`) without ever inventing GPS coordinates.
- **Distinct Vision vs. Multimodal Reasoning:** Separates real YOLO bounding-box detection (`inference-service/main.py` + `lib/yolo.js`) from Gemini multimodal damage reasoning (`lib/gemini.js`).
- **Five Cooperating AI Agents:** `lib/orchestrator.js` executes Vision Agent -> Damage Assessment Agent -> Geospatial Agent -> Risk Prioritisation Agent -> Emergency Response Agent via structured JSON with full audit logs.
- **Scientific Honesty & Human Safeguards:** Clearly labels `SIMULATED` demonstration data, refuses to claim structural safety from imagery alone, refuses to claim 10-meter accuracy without ground truth, flags unverified road conditions, omits unverified detections from GeoJSON/map markers, and requires explicit human commander approval before dispatch.
