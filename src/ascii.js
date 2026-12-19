import { h } from './util.js';

/** True when the visitor asked the OS to reduce motion. */
export const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------------------
// Wordmark (figlet "standard" style, joined at runtime so it stays aligned)
// ---------------------------------------------------------------------------
const GLYPHS = {
  s: ['     ', ' ___ ', '/ __|', '\\__ \\', '|___/', '     '],
  e: ['      ', '  ___ ', ' / _ \\', '|  __/', ' \\___|', '      '],
  l: [' _ ', '| |', '| |', '| |', '|_|', '   '],
  f: ['  __ ', ' / _|', '| |_ ', '|  _|', '|_|  ', '     '],
  q: ['       ', '  __ _ ', ' / _` |', '| (_| |', ' \\__, |', '    |_|'],
  r: ['      ', ' _ __ ', '| \'__|', '| |   ', '|_|   ', '      '],
};

export const WORDMARK = Array.from({ length: 6 }, (_, row) =>
  [...'selfqr'].map((ch) => {
    const g = GLYPHS[ch];
    const w = Math.max(...g.map((x) => x.length));
    return g[row].padEnd(w);
  }).join('').trimEnd()).join('\n');

// ---------------------------------------------------------------------------
// Animation plumbing: stops by itself once its element leaves the page
// ---------------------------------------------------------------------------
function loop(el, fn, fps = 20) {
  let seen = false;
  let waited = 0;
  let last = 0;
  const step = (now) => {
    if (el.isConnected) seen = true;
    else if (seen || ++waited > 180) return; // removed (or never attached): stop
    if (now - last >= 1000 / fps) { last = now; fn(now); }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------------------
// Animated ASCII "QR code" that scrambles into place, holds, then dissolves.
// Purely decorative: it is not a scannable code.
// ---------------------------------------------------------------------------
function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function makeMatrix(n, seed) {
  const rand = rng(seed);
  const dark = Array.from({ length: n }, () => Array.from({ length: n }, () => rand() < 0.5));
  const finder = Array.from({ length: n }, () => Array(n).fill(false));
  const box = (ox, oy, size, inner) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const edge = x === 0 || y === 0 || x === size - 1 || y === size - 1;
        const core = x >= inner && x < size - inner && y >= inner && y < size - inner;
        dark[oy + y][ox + x] = edge || core;
        finder[oy + y][ox + x] = true;
      }
    }
  };
  // timing patterns
  for (let i = 8; i < n - 8; i++) { dark[6][i] = i % 2 === 0; dark[i][6] = i % 2 === 0; }
  // quiet zones around the finders
  for (let i = 0; i < 8; i++) {
    for (const [x, y] of [[i, 7], [7, i], [n - 8, i], [n - 1 - i, 7], [i, n - 8], [7, n - 1 - i]]) dark[y][x] = false;
  }
  box(0, 0, 7, 2); box(n - 7, 0, 7, 2); box(0, n - 7, 7, 2);
  if (n >= 21) box(n - 9, n - 9, 5, 2);
  return { dark, finder };
}

const NOISE = '01<>/\\|+*:;=#%&';

/**
 * @returns {HTMLPreElement} a <pre> that animates by itself.
 */
export function asciiQr({ size = 25, fps = 20 } = {}) {
  const pre = h('pre', { class: 'ascii-qr', 'aria-hidden': 'true' });
  const RESOLVE = 2000;
  const HOLD_END = 5400;
  const CYCLE = 7200;

  let cycle = -1;
  let m;
  let thrIn;
  let thrOut;
  const mid = (size - 1) / 2;

  function setup(seed) {
    m = makeMatrix(size, seed);
    const rand = rng(seed + 7);
    thrIn = Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => {
      const d = Math.hypot(x - mid, y - mid) / (mid * 1.42);
      return Math.min(1, d * 0.55 + rand() * 0.45);
    }));
    thrOut = Array.from({ length: size }, () => Array.from({ length: size }, () => rand()));
  }

  function frame(t) {
    const phase = t % CYCLE;
    const c = Math.floor(t / CYCLE);
    if (c !== cycle) { cycle = c; setup(1234 + c * 7919); }
    let out = '';
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let show = true;
        if (phase < RESOLVE) show = phase / RESOLVE >= thrIn[y][x];
        else if (phase > HOLD_END) show = (phase - HOLD_END) / (CYCLE - HOLD_END) < thrOut[y][x];
        if (show) {
          out += m.dark[y][x] ? (m.finder[y][x] ? '@@' : '##') : '  ';
        } else {
          out += Math.random() < 0.6 ? NOISE[(Math.random() * NOISE.length) | 0].repeat(2) : '  ';
        }
      }
      out += '\n';
    }
    pre.textContent = out;
  }

  if (reducedMotion()) {
    frame(3000);
  } else {
    frame(0);
    const t0 = performance.now();
    loop(pre, (now) => frame(now - t0), fps);
  }
  return pre;
}

// ---------------------------------------------------------------------------
// Typewriter that cycles through a few lines (writes into `target`)
// ---------------------------------------------------------------------------
export function typewriter(target, lines, { speed = 42, hold = 1700 } = {}) {
  if (reducedMotion()) { target.textContent = lines[0]; return; }
  let li = 0;
  let pos = 0;
  let mode = 'type';
  let wait = 0;
  loop(target, () => {
    if (wait > 0) { wait--; return; }
    const line = lines[li];
    if (mode === 'type') {
      pos++;
      if (pos >= line.length) { mode = 'erase'; wait = Math.round(hold / (1000 / 30)); }
    } else {
      pos -= 3;
      if (pos <= 0) { pos = 0; mode = 'type'; li = (li + 1) % lines.length; wait = 6; }
    }
    target.textContent = line.slice(0, Math.max(0, pos));
  }, Math.round(1000 / (speed * 0.8)));
}

// ---------------------------------------------------------------------------
// Tiny inline loader:  [==    ]
// ---------------------------------------------------------------------------
export function asciiLoader(width = 10) {
  const el = h('span', { class: 'ascii-load', role: 'progressbar', 'aria-label': 'Loading' });
  const draw = (i) => {
    const head = i % (width * 2 - 2);
    const p = head < width ? head : width * 2 - 2 - head;
    let bar = '';
    for (let k = 0; k < width; k++) bar += Math.abs(k - p) <= 1 ? '=' : ' ';
    el.textContent = `[${bar}]`;
  };
  draw(0);
  if (!reducedMotion()) {
    let i = 0;
    loop(el, () => draw(i++), 14);
  }
  return el;
}
