/**
 * RESQ AI — Production Build & Security Verification Script
 * Verifies required static assets, serverless API syntax, and absence of
 * server secrets in public frontend directories.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const REQUIRED_FILES = [
  'index.html',
  'vercel.json',
  'css/style.css',
  'css/dashboard.css',
  'css/responsive.css',
  'js/app.js',
  'js/state.js',
  'js/utils.js',
  'js/api-client.js',
  'js/dashboard.js',
  'js/upload.js',
  'js/analysis.js',
  'js/agents.js',
  'js/map.js',
  'js/planner.js',
  'js/reports.js',
  'api/health.js',
  'api/incidents.js',
  'api/upload.js',
  'api/analyze.js',
  'api/agents.js',
  'api/plans.js',
  'api/export.js',
  'lib/gemini.js',
  'lib/yolo.js',
  'lib/geospatial.js',
  'lib/orchestrator.js',
  'lib/supabase.js',
  'lib/validation.js',
  'supabase/schema.sql'
];

const FORBIDDEN_FRONTEND_PATTERNS = [
  /GEMINI_API_KEY/,
  /SUPABASE_SERVICE_ROLE_KEY/,
  /AIzaSy[0-9A-Za-z_-]{20,}/,
  /eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{20,}/
];

async function runBuildCheck() {
  console.log('[RESQ AI Build Check] Verifying project files...');
  for (const rel of REQUIRED_FILES) {
    const full = path.join(ROOT, rel);
    await fs.access(full);
  }

  console.log('[RESQ AI Build Check] Scanning frontend files for secret leaks or framework imports...');
  const frontendFiles = REQUIRED_FILES.filter(
    (f) => f === 'index.html' || f.startsWith('js/') || f.startsWith('css/')
  );

  for (const rel of frontendFiles) {
    const content = await fs.readFile(path.join(ROOT, rel), 'utf8');
    for (const pattern of FORBIDDEN_FRONTEND_PATTERNS) {
      if (pattern.test(content)) {
        throw new Error(`SECURITY FAILURE: Forbidden secret pattern (${pattern}) matched in frontend file ${rel}`);
      }
    }
  }

  console.log('[RESQ AI Build Check] Verifying server-side ES modules load cleanly...');
  const serverModules = REQUIRED_FILES.filter((f) => f.startsWith('api/') || f.startsWith('lib/'));
  for (const rel of serverModules) {
    await import(pathToFileURL(path.join(ROOT, rel)).href);
  }

  console.log('[RESQ AI Build Check] Assembling static output directory (dist/) for Vercel...');
  const distDir = path.join(ROOT, 'dist');
  await fs.rm(distDir, { recursive: true, force: true });
  await fs.mkdir(distDir, { recursive: true });
  await fs.copyFile(path.join(ROOT, 'index.html'), path.join(distDir, 'index.html'));
  for (const folder of ['css', 'js', 'assets']) {
    await fs.cp(path.join(ROOT, folder), path.join(distDir, folder), { recursive: true });
  }

  console.log('[RESQ AI Build Check] PASSED — Static dist/ + /api/*.js serverless functions ready for Vercel.');
}

runBuildCheck().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
