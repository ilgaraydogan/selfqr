import './style.css';
import { config, scanUrl } from './config.js';
import { t } from './i18n.js';
import { auth, claimOwner, qrs, settings as settingsApi } from './db.js';
import { makeQr, qrBlob } from './qr.js';
import { renderSetup } from './setup.js';
import { checkConnection } from './health.js';
import { repoInfo } from './repo.js';
import { asciiQr } from './ascii.js';
import { footer, heroPanel, crumb } from './chrome.js';
import {
  h, toast, confirmDialog, sanitizeHtml, isHttpUrl, randomCode,
  localInputToIso, isoToLocalInput, downloadBlob, slug,
} from './util.js';

const app = document.getElementById('app');
let appSettings = { logo_data_url: null, fg_color: '#111111', bg_color: '#ffffff' };

// ---------------------------------------------------------------------------
// Field definitions per QR type
// ---------------------------------------------------------------------------
const TYPES = ['text', 'url', 'vcard', 'meeting', 'appstore'];
const FIELDS = {
  text: [{ k: 'html', label: 'f_text', kind: 'rich', required: true }],
  url: [{ k: 'url', label: 'f_url', kind: 'url', required: true, ph: 'https://www.example.com' }],
  vcard: [
    { k: 'fullname', label: 'f_fullname', required: true },
    { k: 'org', label: 'f_org' },
    { k: 'title', label: 'f_title' },
    { k: 'email', label: 'f_email', kind: 'email' },
    { k: 'workphone', label: 'f_workphone', kind: 'tel', half: true },
    { k: 'mobile', label: 'f_mobile', kind: 'tel', half: true, ph: '+90' },
    { k: 'website', label: 'f_website', kind: 'url', ph: 'https://' },
    { k: 'country', label: 'f_country' },
    { k: 'address', label: 'f_address', kind: 'textarea' },
  ],
  meeting: [
    { k: 'title', label: 'f_meeting_title', required: true },
    { k: 'organizer', label: 'f_organizer' },
    { k: 'start', label: 'f_start', kind: 'datetime-local', required: true, half: true },
    { k: 'end', label: 'f_end', kind: 'datetime-local', half: true },
    { k: 'location', label: 'f_location' },
    { k: 'agenda', label: 'f_agenda', kind: 'textarea' },
  ],
  appstore: [
    { k: 'appname', label: 'f_appname' },
    { k: 'ios', label: 'f_ios', kind: 'url', required: true, ph: 'https://apps.apple.com/app/…' },
    { k: 'android', label: 'f_android', kind: 'url', ph: 'https://play.google.com/store/apps/details?id=…' },
    { k: 'fallback', label: 'f_fallback', kind: 'url', ph: 'https://' },
  ],
};

// ---------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------
function brand() {
  return h('a', { class: 'brand', href: '#/list' },
    h('span', { class: 'brand-mark', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')),
    h('span', {}, 'selfqr'));
}

function shell(active, content) {
  const link = (route, key) => h('a', { href: `#/${route}`, class: active === route ? 'active' : '' }, t(key));
  app.replaceChildren(
    h('header', { class: 'topbar' },
      h('div', { class: 'wrap topbar-inner' },
        brand(),
        h('nav', { class: 'nav' },
          link('create', 'nav_create'), link('list', 'nav_list'), link('settings', 'nav_settings'),
          h('button', { class: 'nav-signout', onclick: signOut }, t('nav_signout'))),
      )),
    h('main', { class: 'wrap main' }, content),
    footer(),
  );
}

function centered(...children) {
  app.replaceChildren(
    h('main', { class: 'center-page' }, h('div', { class: 'card narrow' }, ...children)),
    footer());
}

/** Sign-in layout: the form on the left, animated ASCII terminal on the right. */
function split(...children) {
  app.replaceChildren(
    h('main', { class: 'auth-page' }, h('div', { class: 'card' }, ...children), heroPanel()),
    footer());
}

async function signOut() {
  try { await auth.signOut(); } catch { /* ignore */ }
  location.hash = '';
  boot();
}

function handleError(err) {
  console.error(err);
  const msg = String(err?.message || '');
  if (/jwt|expired|401|unauthor/i.test(msg) || err?.status === 401) {
    toast(t('err_session'), 'err');
    boot();
    return;
  }
  toast(`${t('err_generic')} ${msg}`, 'err');
}

// ---------------------------------------------------------------------------
// Setup / auth screens
// ---------------------------------------------------------------------------
function setupScreen(opts) {
  renderSetup(app, opts);
}

function authScreen(mode = 'signin') {
  const err = h('p', { class: 'form-error', role: 'alert' });
  const name = h('input', { type: 'text', autocomplete: 'name', required: true });
  const email = h('input', { type: 'email', autocomplete: 'email', required: true });
  const pass = h('input', { type: 'password', autocomplete: mode === 'signin' ? 'current-password' : 'new-password', required: true, minLength: 8 });
  const submit = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, t(mode));

  const form = h('form', {
    class: 'stack',
    onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      submit.disabled = true;
      try {
        if (mode === 'signup') await auth.signUp(name.value.trim(), email.value.trim(), pass.value);
        else await auth.signIn(email.value.trim(), pass.value);
        await boot();
      } catch (e2) {
        err.textContent = e2.message || t('err_generic');
      } finally {
        submit.disabled = false;
      }
    },
  },
  mode === 'signup' ? field(t('f_fullname'), name) : null,
  field(t('f_email'), email),
  field(t('f_password'), pass),
  err,
  submit);

  split(
    brand(),
    h('h1', {}, t(mode === 'signin' ? 'signin_title' : 'signup_title')),
    h('p', { class: 'muted' }, t('signin_hint')),
    form,
    h('button', { class: 'link-btn', onclick: () => authScreen(mode === 'signin' ? 'signup' : 'signin') },
      t(mode === 'signin' ? 'to_signup' : 'to_signin')),
  );
}

function notOwnerScreen() {
  centered(
    brand(),
    h('h1', {}, t('not_owner_title')),
    h('p', { class: 'muted' }, t('not_owner_body')),
    h('div', { class: 'row' },
      h('a', { class: 'btn btn-primary', href: repoInfo()?.url || config.repoUrl, target: '_blank', rel: 'noopener' }, 'GitHub'),
      h('button', { class: 'btn btn-ghost', onclick: signOut }, t('nav_signout'))),
  );
}

// ---------------------------------------------------------------------------
// Form helpers
// ---------------------------------------------------------------------------
function field(label, input, opts = {}) {
  return h('label', { class: `field ${opts.half ? 'half' : ''}` },
    h('span', { class: 'field-label' }, label, opts.required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null),
    input,
    h('span', { class: 'field-error' }));
}

function richEditor(value, onInput) {
  const area = h('div', {
    class: 'rich-area', contentEditable: 'true', role: 'textbox', 'aria-multiline': 'true',
    html: sanitizeHtml(value || ''),
    oninput: () => onInput(sanitizeHtml(area.innerHTML)),
  });
  const btn = (cmd, label, title) => h('button', {
    type: 'button', class: 'rich-btn', title, 'aria-label': title,
    onmousedown: (e) => e.preventDefault(),
    onclick: () => { document.execCommand(cmd); area.focus(); onInput(sanitizeHtml(area.innerHTML)); },
  }, label);
  return h('div', { class: 'rich' },
    h('div', { class: 'rich-bar' },
      btn('bold', h('b', {}, 'B'), 'Bold'), btn('italic', h('i', {}, 'I'), 'Italic'),
      btn('underline', h('u', {}, 'U'), 'Underline'),
      btn('insertUnorderedList', '•', 'List'), btn('insertOrderedList', '1.', 'Numbered list')),
    area);
}

function defaultName(type, p) {
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const guess = { url: host(p.url), vcard: p.fullname, meeting: p.title, appstore: p.appname || host(p.ios),
    text: (p.html || '').replace(/<[^>]*>/g, ' ').trim().slice(0, 40) }[type];
  return guess || t(`type_${type}`);
}

// ---------------------------------------------------------------------------
// Create / edit
// ---------------------------------------------------------------------------
async function editorView(id) {
  let row = null;
  if (id) {
    try { row = await qrs.get(id); } catch (e) { handleError(e); return; }
    if (!row) { location.hash = '#/list'; return; }
  }

  const state = row
    ? { ...row, payload: { ...row.payload } }
    : { code: randomCode(), name: '', type: 'url', payload: {}, use_logo: true, max_uses: null, expires_at: null, is_active: true };
  const payloads = { [state.type]: state.payload };

  const fieldsBox = h('div', { class: 'fields' });
  const typeTabs = h('div', { class: 'seg', role: 'tablist' });

  const nameInput = h('input', {
    type: 'text', value: state.name, placeholder: t('f_name_ph'), maxLength: 120,
    oninput: (e) => { state.name = e.target.value; },
  });

  const limitOn = h('input', { type: 'checkbox', checked: state.max_uses != null });
  const limitVal = h('input', { type: 'number', min: 1, placeholder: '100', value: state.max_uses ?? '', disabled: state.max_uses == null });
  limitOn.addEventListener('change', () => { limitVal.disabled = !limitOn.checked; if (limitOn.checked) limitVal.focus(); });

  const expOn = h('input', { type: 'checkbox', checked: !!state.expires_at });
  const expVal = h('input', { type: 'datetime-local', value: isoToLocalInput(state.expires_at), disabled: !state.expires_at });
  expOn.addEventListener('change', () => { expVal.disabled = !expOn.checked; if (expOn.checked) expVal.focus(); });

  const activeToggle = h('input', { type: 'checkbox', checked: state.is_active });
  const logoToggle = h('input', {
    type: 'checkbox', checked: state.use_logo,
    onchange: () => { state.use_logo = logoToggle.checked; renderPreview(); },
  });

  function renderTabs() {
    typeTabs.replaceChildren(...TYPES.map((tp) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(state.type === tp),
      class: state.type === tp ? 'on' : '',
      onclick: () => {
        payloads[state.type] = state.payload;
        state.type = tp;
        state.payload = payloads[tp] || {};
        renderTabs();
        renderFields();
      },
    }, t(`type_${tp}`))));
  }

  function renderFields() {
    fieldsBox.replaceChildren(...FIELDS[state.type].map((f) => {
      const set = (v) => {
        state.payload[f.k] = v;
        const el = fieldsBox.querySelector(`[data-key="${f.k}"]`);
        if (el?.classList.contains('invalid')) { el.classList.remove('invalid'); el.querySelector('.field-error').textContent = ''; }
      };
      let input;
      if (f.kind === 'rich') {
        input = richEditor(state.payload[f.k], set);
      } else if (f.kind === 'textarea') {
        input = h('textarea', { rows: 3, value: state.payload[f.k] || '', oninput: (e) => set(e.target.value) });
      } else {
        const shown = f.kind === 'datetime-local' ? isoToLocalInput(state.payload[f.k]) : state.payload[f.k];
        input = h('input', {
          type: f.kind || 'text', value: shown || '', placeholder: f.ph || '',
          oninput: (e) => set(e.target.value),
        });
      }
      const el = field(t(f.label), input, f);
      el.dataset.key = f.k;
      return el;
    }));
  }

  function validate() {
    let ok = true;
    for (const el of fieldsBox.querySelectorAll('.field')) el.classList.remove('invalid');
    for (const f of FIELDS[state.type]) {
      const v = (state.payload[f.k] || '').toString();
      const plain = f.kind === 'rich' ? v.replace(/<[^>]*>/g, '').trim() : v.trim();
      let msg = '';
      if (f.required && !plain) msg = t('err_required');
      else if (f.kind === 'url' && plain && !isHttpUrl(plain)) msg = t('err_url');
      if (msg) {
        ok = false;
        const el = fieldsBox.querySelector(`[data-key="${f.k}"]`);
        el.classList.add('invalid');
        el.querySelector('.field-error').textContent = msg;
      }
    }
    return ok;
  }

  // Preview
  const qrBox = h('div', { class: 'qr-box' });
  const linkText = h('code', { class: 'qr-link' }, scanUrl(state.code));
  const dlPng = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', disabled: !row, onclick: () => download('png') }, t('download_png'));
  const dlSvg = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', disabled: !row, onclick: () => download('svg') }, t('download_svg'));
  const copyBtn = h('button', {
    class: 'btn btn-ghost btn-sm', type: 'button',
    onclick: async () => {
      await navigator.clipboard.writeText(scanUrl(state.code));
      copyBtn.textContent = t('copied');
      setTimeout(() => { copyBtn.textContent = t('copy_link'); }, 1500);
    },
  }, t('copy_link'));

  function qrOpts() {
    return {
      data: scanUrl(state.code),
      logo: state.use_logo ? appSettings.logo_data_url : null,
      fg: appSettings.fg_color, bg: appSettings.bg_color,
    };
  }
  function renderPreview() {
    qrBox.replaceChildren();
    makeQr({ ...qrOpts(), size: 280 }).append(qrBox);
  }
  async function download(ext) {
    const blob = await qrBlob(qrOpts(), ext);
    downloadBlob(blob, `${slug(state.name)}-${state.code}.${ext}`);
  }

  const submit = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, t(row ? 'save_update' : 'save_create'));

  const form = h('form', {
    class: 'card editor',
    novalidate: true,
    onsubmit: async (e) => {
      e.preventDefault();
      if (!validate()) return;
      const maxUses = limitOn.checked && Number(limitVal.value) > 0 ? Math.floor(Number(limitVal.value)) : null;
      const expires = expOn.checked ? localInputToIso(expVal.value) : null;
      const payload = {};
      for (const f of FIELDS[state.type]) {
        const v = state.payload[f.k];
        if (v == null || String(v).trim() === '') continue;
        if (f.kind === 'rich') payload[f.k] = sanitizeHtml(v);
        else if (f.kind === 'datetime-local') payload[f.k] = /Z$|[+-]\d\d:\d\d$/.test(v) ? v : localInputToIso(v);
        else payload[f.k] = String(v).trim();
      }
      const record = {
        name: state.name.trim() || defaultName(state.type, payload),
        type: state.type,
        payload,
        use_logo: logoToggle.checked,
        max_uses: maxUses,
        expires_at: expires,
        is_active: activeToggle.checked,
      };
      submit.disabled = true;
      submit.textContent = t('saving');
      try {
        if (row) {
          await qrs.update(row.id, record);
          toast(t('updated'));
          editorView(row.id);
        } else {
          const created = await qrs.create({ ...record, code: state.code });
          toast(t('created'));
          location.hash = `#/edit/${created.id}`;
        }
      } catch (err) {
        handleError(err);
        submit.disabled = false;
        submit.textContent = t(row ? 'save_update' : 'save_create');
      }
    },
  },
  typeTabs,
  field(t('f_name'), nameInput),
  fieldsBox,
  h('hr'),
  h('div', { class: 'options' },
    h('div', { class: 'opt' },
      h('label', { class: 'check' }, limitOn, h('span', {}, t('f_limit'))), limitVal),
    h('div', { class: 'opt' },
      h('label', { class: 'check' }, expOn, h('span', {}, t('f_expiry'))), expVal),
  ),
  h('div', { class: 'toggles' },
    h('label', { class: 'check' }, logoToggle, h('span', {}, t('f_logo'))),
    h('label', { class: 'check' }, activeToggle, h('span', {}, t('f_active')))),
  submit);

  const aside = h('aside', { class: 'card preview' },
    h('h2', { class: 'eyebrow' }, t('preview')),
    qrBox,
    linkText,
    row ? h('p', { class: 'stats' }, `${row.scan_count} ${t('col_scans').toLowerCase()}${row.max_uses ? ` / ${row.max_uses}` : ''}`) : null,
    h('div', { class: 'row wrap-row' }, dlPng, dlSvg, copyBtn),
    h('p', { class: 'hint' }, t('preview_hint')),
  );

  renderTabs();
  renderFields();
  shell(row ? 'list' : 'create', h('div', {},
    h('div', { class: 'page-head' }, crumb(row ? `edit/${row.code}` : 'create'), h('h1', {}, t(row ? 'edit_qr' : 'new_qr')),
      row ? null : h('p', { class: 'muted' }, t('new_hint'))),
    h('div', { class: 'editor-grid' }, form, aside)));
  renderPreview();
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------
function statusOf(r) {
  if (!r.is_active) return ['inactive', t('st_inactive')];
  if (r.expires_at && new Date(r.expires_at) <= new Date()) return ['expired', t('st_expired')];
  if (r.max_uses != null && r.scan_count >= r.max_uses) return ['limit', t('st_limit')];
  return ['active', t('st_active')];
}

async function listView() {
  shell('list', h('div', { class: 'page-head' }, crumb('list'), h('h1', {}, t('nav_list')), h('p', { class: 'muted' }, t('list_hint'))));
  let rows;
  try { rows = await qrs.list(); } catch (e) { handleError(e); return; }

  const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

  const content = rows.length === 0
    ? h('div', { class: 'card empty' },
      h('div', { class: 'ascii-box' }, asciiQr({ size: 17 })),
      h('p', { class: 'empty-art' }, t('empty_art')),
      h('a', { class: 'btn btn-primary', href: '#/create' }, t('list_create_first')))
    : h('div', { class: 'card table-card' }, h('table', { class: 'table' },
      h('thead', {}, h('tr', {},
        h('th', {}, ''), h('th', {}, t('col_name')), h('th', {}, t('col_type')), h('th', {}, t('col_scans')),
        h('th', {}, t('col_expiry')), h('th', {}, t('col_status')), h('th', {}, ''))),
      h('tbody', {}, rows.map((r) => {
        const [st, stLabel] = statusOf(r);
        const thumb = h('div', { class: 'thumb' });
        makeQr({ data: scanUrl(r.code), fg: appSettings.fg_color, bg: appSettings.bg_color, size: 56 }).append(thumb);
        return h('tr', {},
          h('td', {}, thumb),
          h('td', {}, h('a', { href: `#/edit/${r.id}`, class: 'row-title' }, r.name), h('div', { class: 'muted small' }, r.code)),
          h('td', {}, t(`type_${r.type}`)),
          h('td', {}, `${r.scan_count}${r.max_uses ? ` / ${r.max_uses}` : ''}`),
          h('td', {}, r.expires_at ? fmt.format(new Date(r.expires_at)) : t('never')),
          h('td', {}, h('span', { class: `pill pill-${st}` }, stLabel)),
          h('td', { class: 'actions' },
            h('a', { class: 'btn btn-ghost btn-sm', href: `#/edit/${r.id}` }, t('edit')),
            h('button', {
              class: 'btn btn-ghost btn-sm danger-text',
              onclick: async () => {
                const ok = await confirmDialog({
                  title: t('confirm_delete_title'), body: t('confirm_delete_body'),
                  okText: t('delete'), cancelText: t('cancel'), danger: true,
                });
                if (!ok) return;
                try { await qrs.remove(r.id); toast(t('deleted')); listView(); } catch (e) { handleError(e); }
              },
            }, t('delete'))));
      }))));

  app.querySelector('main').append(content);
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
function resizeImage(file, max = 192) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

function settingsView() {
  const s = { ...appSettings };
  const preview = h('div', { class: 'qr-box small' });
  const render = () => {
    preview.replaceChildren();
    makeQr({ data: scanUrl('preview'), logo: s.logo_data_url, fg: s.fg_color, bg: s.bg_color, size: 200 }).append(preview);
  };
  const file = h('input', {
    type: 'file', accept: 'image/png,image/jpeg,image/svg+xml,image/webp', class: 'visually-hidden',
    onchange: async () => {
      if (!file.files[0]) return;
      s.logo_data_url = await resizeImage(file.files[0]);
      render();
    },
  });
  const fg = h('input', { type: 'color', value: s.fg_color, oninput: (e) => { s.fg_color = e.target.value; render(); } });
  const bg = h('input', { type: 'color', value: s.bg_color, oninput: (e) => { s.bg_color = e.target.value; render(); } });
  const save = h('button', {
    class: 'btn btn-primary',
    onclick: async () => {
      save.disabled = true;
      try {
        await settingsApi.save(s);
        appSettings = s;
        toast(t('settings_saved'));
      } catch (e) { handleError(e); } finally { save.disabled = false; }
    },
  }, t('settings_save'));

  shell('settings', h('div', {},
    h('div', { class: 'page-head' }, crumb('settings'), h('h1', {}, t('settings_title')), h('p', { class: 'muted' }, t('settings_hint'))),
    h('div', { class: 'editor-grid' },
      h('div', { class: 'card stack' },
        h('h2', { class: 'eyebrow' }, t('settings_logo')),
        h('p', { class: 'muted' }, t('settings_logo_hint')),
        h('div', { class: 'row' },
          h('label', { class: 'btn btn-ghost' }, file, t('settings_logo_pick')),
          h('button', { class: 'btn btn-ghost', onclick: () => { s.logo_data_url = null; render(); } }, t('settings_logo_remove'))),
        h('div', { class: 'row' },
          h('label', { class: 'color' }, fg, t('settings_fg')),
          h('label', { class: 'color' }, bg, t('settings_bg'))),
        h('div', {}, save)),
      h('aside', { class: 'card preview' }, h('h2', { class: 'eyebrow' }, t('preview')), preview))));
  render();
}

// ---------------------------------------------------------------------------
// Router & boot
// ---------------------------------------------------------------------------
async function route() {
  const [, view, id] = (location.hash || '#/list').split('/');
  if (view === 'create') return editorView(null);
  if (view === 'edit' && id) return editorView(id);
  if (view === 'settings') return settingsView();
  return listView();
}

let ready = false;
async function boot() {
  ready = false;
  // ?setup shows the setup wizard even on a configured site (preview / docs).
  if (!config.isConfigured || new URLSearchParams(location.search).has('setup')) return setupScreen();
  // Once per browser session, make sure the database side is really set up.
  if (sessionStorage.getItem('selfqr.health') !== config.dataApiUrl) {
    const health = await checkConnection(config.dataApiUrl, config.authUrl).catch(() => null);
    if (health && !health.ok) {
      const failed = health.steps.find((x) => !x.ok);
      if (failed && failed.reason !== 'network') return setupScreen({ configuredUrl: config.dataApiUrl, failedStep: failed.id });
    }
    if (health?.ok) sessionStorage.setItem('selfqr.health', config.dataApiUrl);
  }
  const session = await auth.session();
  if (!session) return authScreen('signin');
  // Right after sign-up the session token can take a moment to be issued, so
  // the database may not see the user yet. Retry briefly before deciding.
  let status;
  for (let attempt = 0; attempt < 4; attempt++) {
    try { status = await claimOwner(); } catch (e) { status = null; if (attempt === 3) { handleError(e); return authScreen('signin'); } }
    if (status === 'owner' || status === 'not_owner') break;
    await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
  }
  if (status === 'not_owner') return notOwnerScreen();
  if (status !== 'owner') return authScreen('signin');
  try { appSettings = await settingsApi.get(); } catch { /* defaults */ }
  ready = true;
  route();
}

window.addEventListener('hashchange', () => { if (ready) route(); });
boot();
