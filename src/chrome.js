import { config } from './config.js';
import { repoInfo } from './repo.js';
import { t } from './i18n.js';
import { h } from './util.js';
import { asciiQr, typewriter, WORDMARK } from './ascii.js';

const repoUrl = () => repoInfo()?.url || config.repoUrl;

function column(title, links) {
  return h('nav', { class: 'footer-col', 'aria-label': title },
    h('h2', {}, title),
    h('ul', {}, links.map(([label, href]) =>
      h('li', {}, h('a', { href, target: '_blank', rel: 'noopener' }, label, h('span', { 'aria-hidden': 'true' }, ' ↗'))))));
}

/** Site footer. `compact` is a single line for the scan pages. */
export function footer({ compact = false } = {}) {
  const repo = repoUrl();
  if (compact) {
    return h('footer', { class: 'site-footer compact' },
      h('a', { href: repo, target: '_blank', rel: 'noopener' }, t('r_powered')),
      h('span', { 'aria-hidden': 'true' }, ' · '),
      h('span', {}, t('footer_status')));
  }
  return h('footer', { class: 'site-footer' },
    h('div', { class: 'wrap footer-grid' },
      h('div', { class: 'footer-brand' },
        h('pre', { class: 'wordmark', 'aria-hidden': 'true' }, WORDMARK),
        h('p', { class: 'muted' }, t('footer_tagline'))),
      column(t('footer_project'), [
        [t('footer_source'), repo],
        [t('footer_docs'), `${repo}#readme`],
        [t('footer_issues'), `${repo}/issues`],
        [t('footer_license'), `${repo}/blob/main/LICENSE`],
      ]),
      column(t('footer_stack'), [
        ['GitHub Pages', 'https://pages.github.com'],
        ['Neon Postgres', 'https://neon.com'],
        ['Vite', 'https://vite.dev'],
      ])),
    h('div', { class: 'wrap footer-bar' },
      h('span', {}, `© ${new Date().getFullYear()} selfqr · MIT`),
      h('span', { class: 'footer-status' }, h('i', { class: 'dot', 'aria-hidden': 'true' }), t('footer_status'))));
}

/** Dark "terminal" panel with the animated ASCII QR and a typing prompt. */
export function heroPanel() {
  const out = h('span', { class: 'type-out' });
  const panel = h('aside', { class: 'hero', 'aria-hidden': 'true' },
    h('div', { class: 'hero-bar' }, h('i'), h('i'), h('i'), h('span', {}, 'selfqr ~ zsh')),
    h('div', { class: 'hero-body' },
      h('div', { class: 'hero-qr' }, asciiQr({ size: 25 }), h('div', { class: 'hero-scan' })),
      h('p', { class: 'hero-prompt' }, h('span', { class: 'ps' }, '$ '), out, h('span', { class: 'caret' }))));
  typewriter(out, [t('hero_l1'), t('hero_l2'), t('hero_l3'), t('hero_l4')]);
  return panel;
}

/** Breadcrumb-style label shown above page titles, e.g. ~/selfqr/list */
export function crumb(path) {
  return h('p', { class: 'crumb' }, h('span', { 'aria-hidden': 'true' }, '~/selfqr/'), path);
}
