/**
 * web/api/auth.js
 *
 * Vercel Serverless Proxy for Neon Managed Auth (Google OAuth + Email/Password).
 * Keeps auth cookies first-party on the app origin without custom domain costs.
 */

import { ensureUserProfile, getOrigin } from './_auth.js';

const ALLOWED_ACTIONS = new Set([
  'get-session',
  'sign-in/social',
  'sign-up/email',
  'sign-in/email',
  'sign-out',
]);

function rewriteSetCookie(cookieStr) {
  // Bind cookies first-party to the active app origin without Domain or SameSite=None
  return cookieStr
    .replace(/;\s*Domain=[^;]+/gi, '')
    .replace(/;\s*Partitioned/gi, '')
    .replace(/;\s*SameSite=None/gi, '; SameSite=Lax');
}

export default async function handler(req, res) {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  if (!baseUrl) {
    return res.status(503).json({
      error: 'Neon Auth is not configured on this deployment yet.',
    });
  }

  const urlObj = new URL(req.url, 'http://localhost');
  const action = String(urlObj.searchParams.get('action') || '').replace(/^\/+/, '');
  if (!ALLOWED_ACTIONS.has(action)) {
    return res.status(400).json({ error: 'Unsupported auth action' });
  }

  const upstreamUrl = new URL(`${baseUrl}/${action}`);
  const verifier = urlObj.searchParams.get('neon_auth_session_verifier');
  if (verifier && action === 'get-session') {
    upstreamUrl.searchParams.set('neon_auth_session_verifier', verifier);
  }

  const headers = {
    origin: getOrigin(req),
  };
  if (req.headers.cookie) {
    headers.cookie = req.headers.cookie;
  }

  const fetchOpts = {
    method: req.method,
    headers,
  };

  if (req.method === 'POST') {
    headers['content-type'] = 'application/json';
    let bodyObj = {};
    try {
      bodyObj = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    } catch {
      return res.status(400).json({ error: 'Invalid JSON request body' });
    }
    fetchOpts.body = JSON.stringify(bodyObj);
  }

  try {
    const upstreamRes = await fetch(upstreamUrl.toString(), fetchOpts);

    const rawCookies = typeof upstreamRes.headers.getSetCookie === 'function'
      ? upstreamRes.headers.getSetCookie()
      : [];

    if (rawCookies.length > 0) {
      res.setHeader(
        'Set-Cookie',
        rawCookies.map((c) => rewriteSetCookie(c))
      );
    }

    const text = await upstreamRes.text();
    let payload = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = { raw: text };
    }

    if (upstreamRes.ok && payload && payload.user && payload.user.id) {
      await ensureUserProfile(payload.user);
    }

    res.setHeader('Cache-Control', 'no-store');
    return res.status(upstreamRes.status).json(payload);
  } catch (err) {
    console.error('Neon Auth proxy error:', err);
    return res.status(502).json({ error: 'Authentication service unreachable' });
  }
}
