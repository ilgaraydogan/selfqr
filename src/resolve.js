import './style.css';
import { config } from './config.js';
import { t } from './i18n.js';
import { asciiQr, asciiLoader } from './ascii.js';
import { footer } from './chrome.js';
import { h, sanitizeHtml, isHttpUrl, downloadBlob, slug } from './util.js';

const root = document.getElementById('app');
const code = decodeURIComponent(location.search.replace(/^\?/, '').split('&')[0] || '').trim();

function page(...children) {
  root.replaceChildren(h('main', { class: 'center-page' },
    h('div', { class: 'card narrow scan-card' }, ...children),
    footer({ compact: true })));
}

function message(text, icon = '!') {
  page(h('div', { class: 'scan-icon', 'aria-hidden': 'true' }, icon), h('h1', { class: 'scan-msg' }, text));
}

function go(url) {
  if (!isHttpUrl(url)) return message(t('r_not_found'));
  page(h('p', { class: 'muted' }, t('r_redirecting')), h('a', { class: 'btn btn-primary', href: url }, t('r_open')));
  location.replace(url);
}

// --- vCard -----------------------------------------------------------------
function vcardText(p) {
  const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const parts = (p.fullname || '').trim().split(/\s+/);
  const last = parts.length > 1 ? parts.pop() : '';
  const lines = [
    'BEGIN:VCARD', 'VERSION:3.0',
    `N:${esc(last)};${esc(parts.join(' '))};;;`,
    `FN:${esc(p.fullname)}`,
    p.org && `ORG:${esc(p.org)}`,
    p.title && `TITLE:${esc(p.title)}`,
    p.email && `EMAIL;TYPE=INTERNET:${esc(p.email)}`,
    p.workphone && `TEL;TYPE=WORK,VOICE:${esc(p.workphone)}`,
    p.mobile && `TEL;TYPE=CELL:${esc(p.mobile)}`,
    p.website && `URL:${esc(p.website)}`,
    (p.address || p.country) && `ADR;TYPE=WORK:;;${esc(p.address)};;;;${esc(p.country)}`,
    'END:VCARD',
  ].filter(Boolean);
  return lines.join('\r\n');
}

function renderVcard(p) {
  const row = (label, value, href) => value
    ? h('div', { class: 'kv' }, h('span', { class: 'muted small' }, label),
      href ? h('a', { href }, value) : h('span', {}, value))
    : null;
  page(
    h('div', { class: 'avatar', 'aria-hidden': 'true' }, (p.fullname || '?').trim().charAt(0).toUpperCase()),
    h('h1', {}, p.fullname),
    p.title || p.org ? h('p', { class: 'muted' }, [p.title, p.org].filter(Boolean).join(' · ')) : null,
    h('div', { class: 'kv-list' },
      row(t('f_email'), p.email, p.email && `mailto:${p.email}`),
      row(t('f_mobile'), p.mobile, p.mobile && `tel:${p.mobile.replace(/\s/g, '')}`),
      row(t('f_workphone'), p.workphone, p.workphone && `tel:${p.workphone.replace(/\s/g, '')}`),
      row(t('f_website'), p.website, isHttpUrl(p.website) ? p.website : null),
      row(t('f_address'), [p.address, p.country].filter(Boolean).join(', '))),
    h('button', {
      class: 'btn btn-primary btn-block',
      onclick: () => downloadBlob(new Blob([vcardText(p)], { type: 'text/vcard' }), `${slug(p.fullname)}.vcf`),
    }, t('r_add_contact')),
  );
}

// --- Meeting ---------------------------------------------------------------
function icsText(p) {
  const fmt = (v) => new Date(v).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const start = new Date(p.start);
  const end = p.end ? new Date(p.end) : new Date(start.getTime() + 60 * 60 * 1000);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//selfqr//EN', 'BEGIN:VEVENT',
    `UID:${code}@selfqr`, `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`, `DTEND:${fmt(end)}`,
    `SUMMARY:${esc(p.title)}`,
    p.location && `LOCATION:${esc(p.location)}`,
    (p.agenda || p.organizer) && `DESCRIPTION:${esc([p.organizer, p.agenda].filter(Boolean).join('\n\n'))}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean).join('\r\n');
}

function renderMeeting(p) {
  const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'short' });
  page(
    h('div', { class: 'scan-icon', 'aria-hidden': 'true' }, '◷'),
    h('h1', {}, p.title),
    p.organizer ? h('p', { class: 'muted' }, p.organizer) : null,
    h('div', { class: 'kv-list' },
      h('div', { class: 'kv' }, h('span', { class: 'muted small' }, t('f_start')), h('span', {}, fmt.format(new Date(p.start)))),
      p.end ? h('div', { class: 'kv' }, h('span', { class: 'muted small' }, t('f_end').replace(/\s*\(.*\)/, '')), h('span', {}, fmt.format(new Date(p.end)))) : null,
      p.location ? h('div', { class: 'kv' }, h('span', { class: 'muted small' }, t('f_location')), h('span', {}, p.location)) : null),
    p.agenda ? h('div', { class: 'agenda' }, h('h2', { class: 'eyebrow' }, t('f_agenda')), h('p', { class: 'prewrap' }, p.agenda)) : null,
    h('button', {
      class: 'btn btn-primary btn-block',
      onclick: () => downloadBlob(new Blob([icsText(p)], { type: 'text/calendar' }), `${slug(p.title)}.ics`),
    }, t('r_add_calendar')),
  );
}

// --- App -------------------------------------------------------------------
function renderApp(p) {
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  if (isIOS && isHttpUrl(p.ios)) return go(p.ios);
  if (isAndroid && isHttpUrl(p.android)) return go(p.android);
  if (!isIOS && !isAndroid && isHttpUrl(p.fallback)) return go(p.fallback);
  page(
    h('div', { class: 'scan-icon', 'aria-hidden': 'true' }, '↓'),
    h('h1', {}, p.appname || t('r_get_app')),
    h('div', { class: 'stack' },
      isHttpUrl(p.ios) ? h('a', { class: 'btn btn-primary btn-block', href: p.ios }, 'App Store') : null,
      isHttpUrl(p.android) ? h('a', { class: 'btn btn-ghost btn-block', href: p.android }, 'Google Play') : null,
      isHttpUrl(p.fallback) ? h('a', { class: 'btn btn-ghost btn-block', href: p.fallback }, t('r_open')) : null),
  );
}

// --- Main ------------------------------------------------------------------
async function main() {
  if (!code) return message(t('r_not_found'));
  if (!config.isConfigured) return message(t('r_error'));
  page(h('div', { class: 'decode' }, asciiQr({ size: 17 }), h('p', { class: 'decode-label' }, t('r_decoding')), asciiLoader(12)));

  let res;
  try {
    // The Data API needs a JWT even for public calls. Neon Auth hands out a
    // short-lived token with role=anonymous, which can only run selfqr_resolve.
    const tr = await fetch(`${config.authUrl}/token/anonymous`, { credentials: 'omit' });
    if (!tr.ok) throw new Error(`token HTTP ${tr.status}`);
    const { token } = await tr.json();
    const r = await fetch(`${config.dataApiUrl}/rpc/selfqr_resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ p_code: code }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    res = await r.json();
  } catch (e) {
    console.error(e);
    return message(t('r_error'));
  }

  const p = res.payload || {};
  switch (res.status) {
    case 'ok': break;
    case 'expired': return message(t('r_expired'), '⌛');
    case 'limit_reached': return message(t('r_limit'), '∅');
    case 'inactive': return message(t('r_inactive'), '‖');
    default: return message(t('r_not_found'), '?');
  }
  document.title = res.name || 'selfqr';

  switch (res.type) {
    case 'url': return go(p.url);
    case 'appstore': return renderApp(p);
    case 'vcard': return renderVcard(p);
    case 'meeting': return renderMeeting(p);
    case 'text':
    default:
      return page(h('h1', {}, res.name), h('div', { class: 'rich-view', html: sanitizeHtml(p.html || '') }));
  }
}

main();
