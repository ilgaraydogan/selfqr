import { createClient } from '@neon/neon-js';
import { config } from './config.js';
import { createDemo } from './demo.js';

// ?demo works on the local dev server only; the flag is false in production builds.
const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');
const demo = DEMO ? createDemo() : null;

let client = null;

export function db() {
  if (!client) {
    client = createClient({
      auth: { url: config.authUrl },
      dataApi: { url: config.dataApiUrl },
    });
  }
  return client;
}

/** Better Auth returns { data, error }; some versions throw. Normalize to throw. */
async function call(promise) {
  const res = await promise;
  if (res && res.error) {
    const e = new Error(res.error.message || res.error.code || 'error');
    e.code = res.error.code;
    e.status = res.error.status;
    throw e;
  }
  return res?.data ?? res;
}

const realAuth = {
  async session() {
    try {
      const data = await call(db().auth.getSession());
      return data?.session ? data : null;
    } catch {
      return null;
    }
  },
  signIn: (email, password) => call(db().auth.signIn.email({ email, password })),
  signUp: (name, email, password) => call(db().auth.signUp.email({ name, email, password })),
  signOut: () => call(db().auth.signOut()),
};

const realClaimOwner = () => call(db().rpc('selfqr_claim_owner'));

const QR_COLUMNS = 'id,code,name,type,payload,use_logo,max_uses,expires_at,is_active,scan_count,last_scanned_at,created_at,updated_at';

const realQrs = {
  list: () => call(db().from('qr_codes').select(QR_COLUMNS).order('created_at', { ascending: false })),
  get: async (id) => {
    const rows = await call(db().from('qr_codes').select(QR_COLUMNS).eq('id', id).limit(1));
    return rows?.[0] || null;
  },
  create: async (row) => {
    const rows = await call(db().from('qr_codes').insert(row).select(QR_COLUMNS));
    return rows?.[0];
  },
  update: async (id, row) => {
    const rows = await call(db().from('qr_codes').update(row).eq('id', id).select(QR_COLUMNS));
    return rows?.[0];
  },
  remove: (id) => call(db().from('qr_codes').delete().eq('id', id)),
};

const realSettings = {
  async get() {
    const rows = await call(db().from('selfqr_settings').select('logo_data_url,fg_color,bg_color').limit(1));
    return rows?.[0] || { logo_data_url: null, fg_color: '#111111', bg_color: '#ffffff' };
  },
  save: (s) => call(db().from('selfqr_settings').upsert({ singleton: true, ...s, updated_at: new Date().toISOString() })),
};

export const auth = demo ? demo.demoAuth : realAuth;
export const claimOwner = demo ? demo.demoClaimOwner : realClaimOwner;
export const qrs = demo ? demo.demoQrs : realQrs;
export const settings = demo ? demo.demoSettings : realSettings;
