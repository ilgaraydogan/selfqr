/**
 * Checks a Neon Data API URL step by step, the same way the scan page uses it.
 * Every step reports ok / fail with a reason code the UI can explain.
 */
export function deriveAuthUrl(dataApiUrl) {
  try {
    const u = new URL(dataApiUrl);
    u.hostname = u.hostname.replace('.apirest.', '.neonauth.');
    u.pathname = u.pathname.replace(/\/rest\/v1\/?$/, '/auth');
    return u.toString().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export const DATA_API_PATTERN = /^https:\/\/[a-z0-9-]+\.apirest\.[a-z0-9.-]+\.neon\.(tech|build)\/[^/]+\/rest\/v1\/?$/i;

/**
 * Returns { ok, steps: [{ id, ok, reason }] }
 *   url      – the URL looks like a Neon Data API URL
 *   auth     – Neon Auth hands out an anonymous token
 *   schema   – selfqr_resolve exists and the API can see it (setup.sql + schema cache)
 */
export async function checkConnection(rawUrl, authUrlOverride) {
  const steps = [];
  const url = (rawUrl || '').trim().replace(/\/+$/, '');
  const push = (id, ok, reason) => { steps.push({ id, ok, reason }); return ok; };

  if (!push('url', DATA_API_PATTERN.test(url), DATA_API_PATTERN.test(url) ? null : 'bad_format')) {
    return { ok: false, steps };
  }

  const authUrl = authUrlOverride || deriveAuthUrl(url);
  let token;
  try {
    const r = await fetch(`${authUrl}/token/anonymous`, { credentials: 'omit' });
    if (!r.ok) return push('auth', false, r.status === 404 ? 'auth_disabled' : `http_${r.status}`), { ok: false, steps };
    token = (await r.json()).token;
    if (!token) return push('auth', false, 'no_token'), { ok: false, steps };
    push('auth', true);
  } catch {
    push('auth', false, 'network');
    return { ok: false, steps };
  }

  try {
    const r = await fetch(`${url}/rpc/selfqr_resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ p_code: '__selfqr_health__' }),
    });
    const body = await r.json().catch(() => ({}));
    if (r.ok && body && body.status) return push('schema', true), { ok: true, steps };
    if (body?.code === 'PGRST202') return push('schema', false, 'not_in_cache'), { ok: false, steps };
    if (body?.code === '42501') return push('schema', false, 'no_permission'), { ok: false, steps };
    if (r.status === 401) return push('schema', false, 'data_api_auth'), { ok: false, steps };
    return push('schema', false, `http_${r.status}`), { ok: false, steps };
  } catch {
    push('schema', false, 'network');
    return { ok: false, steps };
  }
}
