// Build-time configuration. On GitHub Pages these come from the repository
// variable NEON_DATA_API_URL (see README). Locally, put them in .env.local.
const dataApiUrl = (import.meta.env.VITE_NEON_DATA_API_URL || '').trim().replace(/\/+$/, '');

function deriveAuthUrl(url) {
  // https://ep-x.apirest.c-2.region.aws.neon.tech/neondb/rest/v1
  //  -> https://ep-x.neonauth.c-2.region.aws.neon.tech/neondb/auth
  try {
    const u = new URL(url);
    u.hostname = u.hostname.replace('.apirest.', '.neonauth.');
    u.pathname = u.pathname.replace(/\/rest\/v1\/?$/, '/auth');
    return u.toString().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

const authUrl = (import.meta.env.VITE_NEON_AUTH_URL || '').trim().replace(/\/+$/, '') || deriveAuthUrl(dataApiUrl);

export const config = {
  dataApiUrl,
  authUrl,
  isConfigured: /^https:\/\/.+\/rest\/v1$/.test(dataApiUrl) && !!authUrl,
  repoUrl: 'https://github.com/ilgaraydogan/selfqr',
};

/** Absolute URL of the scan page for a code, e.g. https://you.github.io/selfqr/r/?abc123 */
export function scanUrl(code) {
  const base = new URL(import.meta.env.BASE_URL || '/', window.location.origin);
  return new URL(`r/?${encodeURIComponent(code)}`, base).toString();
}
