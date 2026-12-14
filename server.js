// DevCollabHub static host - runs purely locally with localStorage/IndexedDB.
// No external dependencies, no cloud configuration needed.

const http = require('http');
const fs = require('fs');
const path = require('path');

loadEnvironmentFile(path.join(__dirname, '.env'));

const requestedPort = Number(process.env.PORT);
const PORT = Number.isInteger(requestedPort) && requestedPort > 0 ? requestedPort : 3000;
const ROOT = path.resolve(__dirname);

// Supabase settings come from .env only. The publishable key is safe for the
// browser; the secret key never leaves this server.
const SUPABASE_URL = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_PUBLISHABLE_KEY = String(process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
const SUPABASE_SECRET_KEY = String(process.env.SUPABASE_SECRET_KEY || '').trim();
const CONNECT_SRC = ["'self'", 'https://api.github.com', SUPABASE_URL]
  .filter(Boolean)
  .join(' ');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
};

function loadEnvironmentFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator < 1) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

function securityHeaders(res, contentType, extra = {}) {
  const { statusCode, ...additionalHeaders } = extra;
  const headers = {
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(), payment=()',
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      `connect-src ${CONNECT_SRC}`,
      "media-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'"
    ].join('; '),
    ...additionalHeaders
  };
  if (process.env.NODE_ENV === 'production') {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }
  res.writeHead(statusCode || 200, headers);
}

async function deleteAccount(req, res) {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || !SUPABASE_SECRET_KEY) {
    return sendJson(res, 503, { error: 'Supabase is not configured on the server.' });
  }
  const authorization = String(req.headers.authorization || '');
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) return sendJson(res, 401, { error: 'Please sign in again.' });

  try {
    // Confirm who the caller is with their own token.
    const meResponse = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${token}`
      }
    });
    if (!meResponse.ok) return sendJson(res, 401, { error: 'Please sign in again.' });
    const me = await meResponse.json();
    if (!me?.id) return sendJson(res, 401, { error: 'Please sign in again.' });

    const deleteResponse = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${encodeURIComponent(me.id)}`, {
      method: 'DELETE',
      headers: {
        apikey: SUPABASE_SECRET_KEY,
        Authorization: `Bearer ${SUPABASE_SECRET_KEY}`
      }
    });
    if (!deleteResponse.ok && deleteResponse.status !== 404) {
      return sendJson(res, 502, { error: 'The account could not be deleted.' });
    }
    return sendJson(res, 200, { deleted: true });
  } catch {
    return sendJson(res, 502, { error: 'The account could not be deleted.' });
  }
}

function sendJson(res, statusCode, body) {
  securityHeaders(res, 'application/json; charset=utf-8', {
    statusCode,
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = requestUrl.pathname;

  // Health check endpoint
  if (pathname === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, { status: 'ok', supabase: Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY) });
  }

  // Browser-safe Supabase settings. The publishable key is designed to be public.
  if (pathname === '/api/config' && req.method === 'GET') {
    return sendJson(res, 200, {
      supabaseUrl: SUPABASE_URL,
      supabaseKey: SUPABASE_PUBLISHABLE_KEY
    });
  }

  // Permanent account deletion. Runs here so the secret key stays on the server.
  if (pathname === '/api/delete-account' && req.method === 'POST') {
    return deleteAccount(req, res);
  }

  if (pathname.startsWith('/api/')) {
    return sendJson(res, 404, { error: 'Not found.' });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    securityHeaders(res, 'text/plain; charset=utf-8', { statusCode: 405, Allow: 'GET, HEAD' });
    return res.end('Method Not Allowed');
  }

  const requestedPath = pathname === '/' ? '/auth.html' : pathname;
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(requestedPath);
  } catch {
    securityHeaders(res, 'text/plain; charset=utf-8', { statusCode: 400 });
    return res.end('Bad Request');
  }

  const filePath = path.resolve(ROOT, `.${decodedPath}`);
  if (!filePath.startsWith(`${ROOT}${path.sep}`)) {
    securityHeaders(res, 'text/plain; charset=utf-8', { statusCode: 403 });
    return res.end('Access denied');
  }

  if (path.basename(filePath).startsWith('.')) {
    securityHeaders(res, 'text/plain; charset=utf-8', { statusCode: 404 });
    return res.end('Not found');
  }

  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) {
      securityHeaders(res, 'text/plain; charset=utf-8', { statusCode: 404 });
      return res.end('Not found');
    }

    const extension = path.extname(filePath).toLowerCase();
    securityHeaders(res, MIME_TYPES[extension] || 'application/octet-stream', {
      'Cache-Control': ['.html', '.js', '.css'].includes(extension) ? 'no-store' : 'public, max-age=3600'
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filePath).on('error', () => {
      if (!res.headersSent) securityHeaders(res, 'text/plain; charset=utf-8', { statusCode: 500 });
      res.end('Unable to read file');
    }).pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`DevCollabHub running at http://localhost:${PORT}`);
  if (SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY) {
    console.log(`Supabase: ${SUPABASE_URL}`);
  } else {
    console.log('Supabase is not configured. Fill in .env and restart.');
  }
});
