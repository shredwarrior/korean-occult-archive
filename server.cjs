#!/usr/bin/env node
/* Koccult: Korean Occult Archive — production static server (Railway).
   Serves dist/ (run `node build.cjs` first) with the same rules as the .htaccess the build writes:
   directory index, trailing-slash redirects, www → bare host, 404 page, gzip, cache and security headers.
   No dependencies. Listens on $PORT (Railway sets it), default 8080. */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const ROOT = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT) || 8080;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.ico': 'image/x-icon', '.gif': 'image/gif', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream',
  '.ktx2': 'image/ktx2', '.hdr': 'application/octet-stream', '.wasm': 'application/wasm',
};
const COMPRESS = /^(text\/|application\/(json|manifest\+json|xml|octet-stream|javascript)|image\/svg\+xml|model\/gltf)/;
const SECURITY = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()', 'Strict-Transport-Security': 'max-age=31536000',
};
const cacheFor = ext => ext === '.html' ? 'no-cache' : (ext === '.css' || ext === '.js') ? 'public, max-age=31536000, immutable'
  : ['.webp', '.jpg', '.jpeg', '.png', '.svg', '.ico', '.bin', '.glb', '.ktx2', '.hdr'].includes(ext) ? 'public, max-age=2592000' : 'public, max-age=3600';
const gzipped = new Map();   // file → { mtime, buf }

function send(req, res, status, file, extra = {}) {
  const ext = path.extname(file).toLowerCase(), type = TYPES[ext] || 'application/octet-stream';
  const stat = fs.statSync(file);
  const headers = { ...SECURITY, 'Content-Type': type, 'Cache-Control': cacheFor(ext), 'Last-Modified': stat.mtime.toUTCString(), Vary: 'Accept-Encoding', ...extra };
  if (status === 200 && req.headers['if-modified-since'] && new Date(req.headers['if-modified-since']) >= new Date(stat.mtime.toUTCString())) { res.writeHead(304, headers); return res.end(); }
  let body = null;
  if (COMPRESS.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && stat.size > 1024) {
    let c = gzipped.get(file);
    if (!c || c.mtime !== stat.mtimeMs) { c = { mtime: stat.mtimeMs, buf: zlib.gzipSync(fs.readFileSync(file), { level: 9 }) }; gzipped.set(file, c); }
    body = c.buf; headers['Content-Encoding'] = 'gzip';
  }
  headers['Content-Length'] = body ? body.length : stat.size;
  res.writeHead(status, headers);
  if (req.method === 'HEAD') return res.end();
  body ? res.end(body) : fs.createReadStream(file).pipe(res);
}

const server = http.createServer((req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
    const host = String(req.headers.host || '');
    const url = new URL(req.url, 'http://x');
    if (/^www\./i.test(host)) { res.writeHead(301, { Location: `https://${host.replace(/^www\./i, '')}${url.pathname}${url.search}` }); return res.end(); }
    let rel; try { rel = decodeURIComponent(url.pathname); } catch { rel = '/__bad__'; }
    const file = path.normalize(path.join(ROOT, rel));
    if ((file !== ROOT && !file.startsWith(ROOT + path.sep)) || rel.split('/').some(seg => seg.startsWith('.') && seg.length > 0)) return notFound(req, res);
    let st = fs.existsSync(file) ? fs.statSync(file) : null;
    if (st && st.isDirectory()) {
      if (!url.pathname.endsWith('/')) { res.writeHead(301, { Location: `${url.pathname}/${url.search}` }); return res.end(); }
      const index = path.join(file, 'index.html');
      return fs.existsSync(index) ? send(req, res, 200, index) : notFound(req, res);
    }
    return st && st.isFile() ? send(req, res, 200, file) : notFound(req, res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); }
    res.end('Server error');
  }
});
function notFound(req, res) {
  const page = path.join(ROOT, req.url.startsWith('/ko/') && fs.existsSync(path.join(ROOT, 'ko/404.html')) ? 'ko/404.html' : '404.html');
  if (fs.existsSync(page)) return send(req, res, 404, page);
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found');
}

if (!fs.existsSync(path.join(ROOT, 'index.html'))) { console.error('dist/ is missing: run `node build.cjs` first.'); process.exit(1); }
server.listen(PORT, '0.0.0.0', () => console.log(`Koccult serving dist/ on :${PORT}`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
