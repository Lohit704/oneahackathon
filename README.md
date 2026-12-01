# RESQ AI — Agentic AI-Powered Disaster Assessment & Emergency Response System

> **"See the Disaster. Understand the Damage. Save Lives."**  
> Built for **PROMPTWARS × TECHSPARK Hackathon** using a clean, framework-free web stack.

## Architecture Overview (Why Every Technology Is Used)
- **HTML5 / CSS3 / Vanilla JavaScript (`index.html`, `css/`, `js/`)**: Fast, framework-free frontend with zero build-step bloat. Runs directly in any modern browser and serves cleanly as static files on Vercel.
- **Lucide Icons, Chart.js, MapLibre GL JS**: Clean emergency icons, detection/risk charts, and an interactive dark geospatial map without requiring paid Mapbox tokens.
- **Node.js + Vercel Serverless Functions (`/api/*.js`, `/lib/*.js`)**: Secure backend REST API endpoints that run on-demand on Vercel. All API keys (`GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) live strictly on the server—never in browser code.
  - *Local vs. Production:* Locally, `npm run dev` runs `scripts/dev-server.js` (built-in Node `http`) to serve static files and route `/api/*` to the exact same `/api/*.js` serverless handlers. On Vercel production, static files are served from the edge CDN and `/api/*.js` run as serverless functions (no Express server required).
- **Google Gemini API (`@google/genai`)**: Multimodal image interpretation, before/after comparison, structured JSON damage summaries, and explainable emergency response reasoning.
- **Python YOLO Inference Service (`inference-service/main.py`)**: Dedicated FastAPI + Ultralytics YOLO server for real bounding-box object detection (`person`, `car`, `bus`, `truck`, `motorcycle`, `bicycle`, `boat`). Kept separate from Vercel because PyTorch/YOLO exceeds serverless bundle and timeout limits.
- **Supabase PostgreSQL + PostGIS + Storage (`supabase/schema.sql`)**: Relational & spatial database storing incidents, media metadata, detections, damage assessments, facility locations, agent execution logs, risk zones, resources, and human-approved response plans, with media stored in Supabase Storage (`disaster-media` bucket) and protected by Row Level Security (RLS).

## Project Structure
```text
resq-ai/
├── index.html                 # Semantic HTML5 Command Centre SPA
├── assets/                    # Simulated flood demo before/after SVG scenes
├── css/                       # style.css, dashboard.css, responsive.css
├── js/                        # Vanilla ES modules (app, state, dashboard, upload, analysis, agents, map, planner, reports)
├── api/                       # Vercel Serverless Functions (health, incidents, upload, analyze, agents, plans, export)
├── lib/                       # Server-side modules (gemini, yolo, geospatial, orchestrator, supabase, validation)
├── inference-service/         # Standalone Python FastAPI + YOLO object detection server
├── supabase/schema.sql        # 12-table PostgreSQL + PostGIS + RLS schema
├── scripts/                   # dev-server.js & build-check.js
├── tests/                     # Vitest unit & API integration tests
├── .env.example
├── vercel.json
├── package.json
└── HACKATHON_EVALUATION.md
```

## Quick Start (Local Development)
1. Install Node dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env`:
   ```bash
   copy .env.example .env
   ```
3. Run tests and production build verification:
   ```bash
   npm test
   npm run build
   ```
4. Start the local Command Centre:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`. Even before adding API keys, you can explore the clearly labelled **SIMULATED DEMO MODE** flood scenario.
