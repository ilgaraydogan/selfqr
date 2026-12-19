import { config } from './config.js';
import { repoInfo } from './repo.js';
import { t } from './i18n.js';
import { h } from './util.js';
import { seaScene, waveStrip, WORDMARK } from './ascii.js';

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
    waveStrip(),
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
      h('span', {}, t('footer_status'))));
}

/** Sign-in side panel: short pitch, the animated ASCII seaside and three benefits. */
export function showcase() {
  const tick = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="10" cy="10" r="10" fill="currentColor" opacity=".16"/><path d="M5.8 10.4l2.8 2.8 5.6-6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const item = (key) => h('li', {}, h('span', { class: 'tick', html: tick }), t(key));
  return h('aside', { class: 'showcase' },
    h('h2', {}, t('show_title')),
    h('p', { class: 'muted' }, t('show_sub')),
    h('div', { class: 'scene', 'aria-hidden': 'true' }, seaScene()),
    h('ul', { class: 'benefits' }, item('show_b1'), item('show_b2'), item('show_b3')));
}
