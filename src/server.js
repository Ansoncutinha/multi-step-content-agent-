'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { loadEnvFile } = require('./env');

loadEnvFile();

const { loadBrands } = require('./tools');
const { runContentPipeline } = require('./orchestrator');
const { EXPORTS_DIR } = require('./exporter');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const PORT = Number(process.env.PORT || 3080);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.jsonl': 'application/x-ndjson; charset=utf-8'
};

let latestResult = null;

function loadLatestFromDisk() {
  const jsonPath = path.join(EXPORTS_DIR, 'weekly_content_pack.json');
  const mdPath = path.join(EXPORTS_DIR, 'weekly_content_pack.md');
  if (fs.existsSync(jsonPath)) {
    const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    if (fs.existsSync(mdPath)) {
      parsed.markdown = fs.readFileSync(mdPath, 'utf8');
    }
    return parsed;
  }
  return null;
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function serveStaticFile(res, filePath) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    sendJson(res, 404, { error: 'Not found' });
    return;
  }
  const ext = path.extname(filePath);
  const content = fs.readFileSync(filePath);
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Content-Length': content.length
  });
  res.end(content);
}

function createServer() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
      const pathname = url.pathname;

      if (req.method === 'GET' && pathname === '/api/health') {
        const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here');
        return sendJson(res, 200, { ok: true, service: 'multi-step-content-agent', liveGeminiConfigured: hasKey });
      }

      if (req.method === 'GET' && pathname === '/api/brands') {
        const brands = loadBrands().map((b) => ({
          id: b.id,
          name: b.name,
          tagline: b.tagline,
          industry: b.industry,
          defaultTheme: b.defaultTheme
        }));
        return sendJson(res, 200, { brands });
      }

      if (req.method === 'GET' && pathname === '/api/latest') {
        if (!latestResult) latestResult = loadLatestFromDisk();
        if (!latestResult) {
          latestResult = await runContentPipeline({ brandId: 'shopzone', offline: true, stressTestReviewer: true, writeExports: true });
        }
        return sendJson(res, 200, latestResult);
      }

      if (req.method === 'POST' && pathname === '/api/run') {
        const body = await readJsonBody(req);
        const result = await runContentPipeline({
          brandId: body.brandId || 'shopzone',
          customTheme: body.customTheme || '',
          offline: body.offline !== undefined ? Boolean(body.offline) : false,
          stressTestReviewer: body.stressTestReviewer !== undefined ? Boolean(body.stressTestReviewer) : true,
          writeExports: true
        });
        latestResult = result;
        return sendJson(res, 200, result);
      }

      if (req.method === 'GET' && pathname.startsWith('/api/export/')) {
        const requested = pathname.replace('/api/export/', '');
        const allowed = new Set([
          'weekly_content_pack.md',
          'weekly_content_pack.json',
          'tool_call_log.json',
          'tool_call_log.jsonl',
          'reviewer_report.json'
        ]);
        if (!allowed.has(requested)) {
          return sendJson(res, 404, { error: 'Export file not found' });
        }
        const filePath = path.join(EXPORTS_DIR, requested);
        if (!fs.existsSync(filePath)) {
          return sendJson(res, 404, { error: 'Export file not yet generated' });
        }
        const ext = path.extname(filePath);
        const content = fs.readFileSync(filePath);
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${requested}"`,
          'Content-Length': content.length
        });
        return res.end(content);
      }

      // Static frontend
      const targetPath = pathname === '/' ? path.join(PUBLIC_DIR, 'index.html') : path.join(PUBLIC_DIR, pathname);
      const resolved = path.resolve(targetPath);
      if (!resolved.startsWith(path.resolve(PUBLIC_DIR))) {
        return sendJson(res, 403, { error: 'Forbidden' });
      }
      return serveStaticFile(res, resolved);
    } catch (err) {
      return sendJson(res, 500, { error: err && err.message ? err.message : 'Internal server error' });
    }
  });
}

if (require.main === module) {
  const server = createServer();
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`Multi-step Content Agent dashboard running at http://localhost:${PORT}`);
  });
}

module.exports = { createServer };
