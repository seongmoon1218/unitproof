#!/usr/bin/env node
/**
 * Tiny static server for the exported `out/` folder.
 * Used for local preview / screenshots and as an alternative to `next start`
 * (which does not apply to `output: 'export'`).
 *
 *   npm run build && npm start        # http://localhost:4173/
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..', 'out');
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', ...headers });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = urlPath.replace(/^\/+/, '');
  let filePath = path.resolve(root, rel || '.');
  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    send(res, 403, 'Forbidden');
    return;
  }

  // CORS for the agentic-web JSON files (mirrors amplify.yml customHeaders)
  const corsHeaders = /\.json$/i.test(filePath) ? { 'Access-Control-Allow-Origin': '*' } : {};

  let stat = null;
  try {
    stat = fs.statSync(filePath);
  } catch {
    stat = null;
  }
  if (stat && stat.isDirectory()) {
    const indexed = path.join(filePath, 'index.html');
    if (fs.existsSync(indexed)) {
      filePath = indexed;
      stat = fs.statSync(filePath);
    }
  }
  if (!stat || !stat.isFile()) {
    const notFound = path.join(root, '404.html');
    if (fs.existsSync(notFound)) {
      send(res, 404, fs.readFileSync(notFound), { 'Content-Type': 'text/html; charset=utf-8' });
    } else {
      send(res, 404, 'Not found');
    }
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] ?? 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
    ...corsHeaders,
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
});

server.listen(port, host, () => {
  console.log(`UnitProof static preview running at http://localhost:${port}/ (serving ${root})`);
});
