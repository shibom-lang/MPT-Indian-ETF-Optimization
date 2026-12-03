/**
 * web/api/_auth.js
 *
 * Shared Neon Auth session helper + public.profiles sync.
 * Verifies the user's session cookie directly with Neon Managed Auth.
 */

import { query } from './db.js';

export function getOrigin(req) {
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'web-six-zeta-72.vercel.app';
  return req.headers.origin || `${proto}://${host}`;
}

export async function getAuthenticatedSession(req) {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  const cookieHeader = req.headers.cookie || '';

  if (!baseUrl || !cookieHeader.includes('neon-auth')) {
    return null;
  }

  try {
    const res = await fetch(`${baseUrl}/get-session`, {
      method: 'GET',
      headers: {
        cookie: cookieHeader,
        origin: getOrigin(req),
      },
    });

    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.user || !data.user.id) return null;
    return data;
  } catch (err) {
    console.warn('Session verification failed:', err.message);
    return null;
  }
}

export async function ensureUserProfile(user) {
  if (!user || !user.id || !user.email) return;
  await query(
    `INSERT INTO public.profiles (id, email, full_name, avatar_url, updated_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (id) DO UPDATE
       SET email = EXCLUDED.email,
           full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name),
           avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
           updated_at = NOW()`,
    [user.id, user.email, user.name || null, user.image || null]
  );
}
