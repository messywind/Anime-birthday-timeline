import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(process.env.DIST_DIR || path.join(__dirname, 'dist'));
const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 3000);
const MAX_IMAGE_BYTES = Number(process.env.MAX_IMAGE_BYTES || 15 * 1024 * 1024);
const PROXY_TIMEOUT_MS = Number(process.env.PROXY_TIMEOUT_MS || 15000);
const MAX_REDIRECTS = 3;

function normalizeBasePath(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed === '/') return '';
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.replace(/\/+$/, '');
}

const BASE_PATH = normalizeBasePath(process.env.APP_BASE_PATH || '/');

const ALLOWED_IMAGE_HOSTS = (process.env.ALLOWED_IMAGE_HOSTS || '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

const COMPRESSIBLE_EXTS = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.svg',
  '.txt',
]);

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && parts[2] === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateIp(address) {
  const normalized = address.toLowerCase();
  if (net.isIPv4(normalized)) {
    return isPrivateIpv4(normalized);
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    // IPv4-mapped IPv6 (e.g., ::ffff:127.0.0.1)
    const mappedPrefix = '::ffff:';
    if (normalized.startsWith(mappedPrefix)) {
      const rest = normalized.slice(mappedPrefix.length);
      if (net.isIPv4(rest)) return isPrivateIpv4(rest);
      // Hex form ::ffff:7f00:1
      const hexParts = rest.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const ipv4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
          return isPrivateIpv4(ipv4);
        }
      }
      return true;
    }
    // Unique local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
    if (
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe8') ||
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb') ||
      normalized.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

function isHostAllowed(hostname) {
  const lower = hostname.toLowerCase();
  if (
    !lower ||
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return false;
  }
  if (ALLOWED_IMAGE_HOSTS.length === 0) return true;
  return ALLOWED_IMAGE_HOSTS.some(
    (allowed) => lower === allowed || lower.endsWith(`.${allowed}`)
  );
}

async function assertSafeTargetUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('INVALID_URL');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('INVALID_PROTOCOL');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  if (!isHostAllowed(hostname)) {
    throw new Error('FORBIDDEN_HOST');
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error('FORBIDDEN_IP');
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error('FORBIDDEN_IP');
  }

  return parsed;
}

async function readStreamWithLimit(body, maxBytes) {
  const reader = body.getReader();
  const chunks = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error('TOO_LARGE');
    }
    chunks.push(value);
  }

  return Buffer.concat(chunks, total);
}

async function handleImageProxy(req, res, parsedReqUrl) {
  const rawTarget = parsedReqUrl.searchParams.get('url');
  if (!rawTarget) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Missing url parameter');
    return;
  }

  try {
    let currentUrl = rawTarget;
    let upstream = null;

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const safeUrl = await assertSafeTargetUrl(currentUrl);
      upstream = await fetch(safeUrl.toString(), {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; ChronoBdayImageProxy/1.0)',
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(PROXY_TIMEOUT_MS),
      });

      if (
        upstream.status >= 300 &&
        upstream.status < 400 &&
        upstream.headers.get('location')
      ) {
        if (hop === MAX_REDIRECTS) {
          res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Too many redirects');
          return;
        }
        currentUrl = new URL(upstream.headers.get('location'), safeUrl).toString();
        continue;
      }
      break;
    }

    if (!upstream || !upstream.ok) {
      const status = upstream ? upstream.status : 502;
      res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`Upstream error ${status}`);
      return;
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) {
      res.writeHead(415, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Upstream resource is not an image');
      return;
    }

    const contentLength = Number(upstream.headers.get('content-length') || 0);
    if (contentLength > MAX_IMAGE_BYTES) {
      res.writeHead(413, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Image exceeds size limit');
      return;
    }

    const buffer = upstream.body
      ? await readStreamWithLimit(upstream.body, MAX_IMAGE_BYTES)
      : Buffer.from(await upstream.arrayBuffer());

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': String(buffer.byteLength),
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : buffer);
  } catch (err) {
    const code = err instanceof Error ? err.message : '';
    if (code === 'INVALID_URL' || code === 'INVALID_PROTOCOL') {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Invalid url parameter');
      return;
    }
    if (code === 'FORBIDDEN_HOST' || code === 'FORBIDDEN_IP') {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Target host is not allowed');
      return;
    }
    if (code === 'TOO_LARGE') {
      res.writeHead(413, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Image exceeds size limit');
      return;
    }
    res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Failed to fetch remote image');
  }
}

async function serveFile(req, res, filePath, cacheControl) {
  const data = await fs.readFile(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const headers = {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
  };

  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (COMPRESSIBLE_EXTS.has(ext) && data.byteLength > 1024 && /\bgzip\b/i.test(acceptEncoding)) {
    const compressed = zlib.gzipSync(data);
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
    headers['Content-Length'] = String(compressed.byteLength);
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : compressed);
    return;
  }

  headers['Content-Length'] = String(data.byteLength);
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : data);
}

const server = http.createServer(async (req, res) => {
  try {
    if (!req.url) {
      res.writeHead(400);
      res.end('Bad Request');
      return;
    }

    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;

    // Root health check always available for container HEALTHCHECK
    if (pathname === '/healthz' || (BASE_PATH && pathname === `${BASE_PATH}/healthz`)) {
      const payload = JSON.stringify({ status: 'ok', basePath: BASE_PATH || '/' });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(req.method === 'HEAD' ? undefined : payload);
      return;
    }

    // Handle configured subpath routing (APP_BASE_PATH)
    let routePath = pathname;
    if (BASE_PATH) {
      if (pathname === BASE_PATH) {
        res.writeHead(302, { Location: `${BASE_PATH}/${parsedUrl.search}` });
        res.end();
        return;
      }
      if (!pathname.startsWith(`${BASE_PATH}/`)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      routePath = pathname.slice(BASE_PATH.length) || '/';
    }

    if (routePath === '/api/img-proxy') {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD' });
        res.end('Method Not Allowed');
        return;
      }
      await handleImageProxy(req, res, parsedUrl);
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      res.end('Method Not Allowed');
      return;
    }

    let decodedPath;
    try {
      decodedPath = decodeURIComponent(routePath);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }

    const relativePath = decodedPath.replace(/^\/+/, '');
    const candidatePath = path.resolve(DIST_DIR, relativePath || 'index.html');

    // Prevent directory traversal
    if (candidatePath !== DIST_DIR && !candidatePath.startsWith(`${DIST_DIR}${path.sep}`)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    try {
      const stat = await fs.stat(candidatePath);
      if (stat.isFile()) {
        const isHashedAsset = routePath.startsWith('/assets/');
        const cacheControl = isHashedAsset
          ? 'public, max-age=31536000, immutable'
          : 'no-cache';
        await serveFile(req, res, candidatePath, cacheControl);
        return;
      }
    } catch {
      // Fall through
    }

    // Do not serve index.html for missing API routes or hashed assets
    if (routePath.startsWith('/api/') || routePath.startsWith('/assets/')) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    // SPA fallback for client-side routes
    const indexPath = path.join(DIST_DIR, 'index.html');
    await serveFile(req, res, indexPath, 'no-cache');
  } catch (err) {
    console.error('[server error]', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Internal Server Error');
  }
});

server.listen(PORT, HOST, () => {
  console.log(
    `[chrono-bday] listening on http://${HOST}:${PORT}${BASE_PATH || '/'} (dist: ${DIST_DIR})`
  );
});

function shutdown(signal) {
  console.log(`[chrono-bday] received ${signal}, shutting down...`);
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
