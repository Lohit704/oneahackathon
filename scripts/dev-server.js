/**
 * RESQ AI — Local Development Server
 * Serves static frontend assets (HTML5/CSS3/Vanilla JS) and executes
 * Vercel-compatible /api/*.js serverless functions locally.
 *
 * NOTE: On Vercel production, this file is NOT used—Vercel serves static files
 * directly from the project root and runs /api/*.js as isolated serverless functions.
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(ROOT_DIR, '.env'), override: true });
let activePort = Number(process.env.PORT || 3000);
let portRetries = 0;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.geojson': 'application/geo+json; charset=utf-8'
};

// Block browser access to server-only directories and sensitive dotfiles
const BLOCKED_PREFIXES = ['/lib/', '/api/_', '/supabase/', '/tests/', '/scripts/', '/inference-service/', '/node_modules/'];
const BLOCKED_FILES = new Set(['/.env', '/.env.example', '/package.json', '/package-lock.json']);

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(reqUrl.pathname);

    // 1. Route /api/* to Vercel Serverless Function modules
    if (pathname.startsWith('/api/')) {
      const fnName = pathname.replace(/^\/api\//, '').replace(/\.js$/, '');
      if (!fnName || fnName.startsWith('_') || fnName.includes('..') || fnName.includes('/')) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ error: 'API endpoint not found.' }));
      }
      const apiPath = path.join(ROOT_DIR, 'api', `${fnName}.js`);
      try {
        await fs.access(apiPath);
      } catch {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ error: `API endpoint /api/${fnName} does not exist.` }));
      }

      // Attach query object similar to Vercel Node runtime
      req.query = Object.fromEntries(reqUrl.searchParams.entries());
      const mod = await import(`${pathToFileURL(apiPath).href}?t=${Date.now()}`);
      return await mod.default(req, res);
    }

    // 2. Prevent static serving of server-side secrets or backend modules
    if (BLOCKED_PREFIXES.some((p) => pathname.startsWith(p)) || BLOCKED_FILES.has(pathname) || pathname.startsWith('/.')) {
      res.statusCode = 403;
      return res.end('Forbidden');
    }

    // 3. Serve static frontend files
    const targetRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const resolvedPath = path.resolve(ROOT_DIR, targetRel);
    if (!resolvedPath.startsWith(ROOT_DIR)) {
      res.statusCode = 403;
      return res.end('Forbidden');
    }

    const data = await fs.readFile(resolvedPath);
    const ext = path.extname(resolvedPath).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    res.end(data);
  } catch (err) {
    if (err.code === 'ENOENT') {
      res.statusCode = 404;
      res.end('Not Found');
    } else {
      console.error('[RESQ AI Dev Server Error]', err);
      res.statusCode = 500;
      res.end('Internal Server Error');
    }
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && portRetries < 10) {
    console.warn(`[RESQ AI] Port ${activePort} is busy, trying port ${activePort + 1}...`);
    activePort += 1;
    portRetries += 1;
    server.listen(activePort);
    return;
  }
  if (err.code === 'EADDRINUSE') {
    console.error(`[RESQ AI] Could not find a free port starting from ${activePort - portRetries}.`);
    process.exit(1);
  }
  throw err;
});

server.listen(activePort, () => {
  console.log(`\n[RESQ AI] Local Command Centre running at http://localhost:${activePort}`);
  console.log(`[RESQ AI] Serving static HTML/CSS/JS + /api/* serverless functions\n`);
});
