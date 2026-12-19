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
  let visible = true;
  // Only animate while the element is on screen, so nothing is rewritten
  // (and no layout work happens) while the visitor scrolls past it.
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; })
    : null;
  io?.observe(el);
  const step = (now) => {
    if (el.isConnected) seen = true;
    else if (seen || ++waited > 180) { io?.disconnect(); return; } // removed (or never attached): stop
    if (visible && !document.hidden && now - last >= 1000 / fps) { last = now; fn(now); }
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

const NOISE = '.:-+*';

/**
 * @returns {HTMLPreElement} a <pre> that animates by itself.
 */
export function asciiQr({ size = 25, fps = 20 } = {}) {
  const pre = h('pre', { class: 'ascii-qr', 'aria-hidden': 'true', style: `height:${size * 1.2}em` });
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
          out += Math.random() < 0.4 ? NOISE[(Math.random() * NOISE.length) | 0].repeat(2) : '  ';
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

// ---------------------------------------------------------------------------
// ASCII seaside, in daylight. The sun shimmers on the water, gulls fly by, a
// sailboat drifts past, waves roll in and one big wave breaks on the shore,
// washes over the QR code printed in the sand and pulls back, leaving a NEW
// QR code behind. Print once, change anytime. Decorative: not scannable.
// Colours come from CSS (.sea .w, .sea .f ...), so the markup stays light.
// ---------------------------------------------------------------------------
const hash = (x, y, k = 0) => {
  const n = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453;
  return n - Math.floor(n);
};
const easeInOut = (u) => u * u * (3 - 2 * u);

const pad = (lines) => {
  const w = Math.max(...lines.map((l) => l.length));
  return lines.map((l) => l.padEnd(w));
};
const CLOUDS = [
  { y: 1, x: 4, speed: 1 / 2100, art: pad(['    .--.      ', ' .-(    ).--.  ', '(___.__)__)___)']) },
  { y: 4, x: 44, speed: 1 / 3000, art: pad(['  .--.  ', ' (____)_)']) },
  { y: 0, x: 74, speed: 1 / 2600, art: pad(['  _  _   ', ' ( `   )_ ', '(    )    `)', ' `--___.-\'']) },
];
const BIRDS = [
  { x: 8, y: 2.6, speed: 1 / 420, phase: 0 },
  { x: 14, y: 3.4, speed: 1 / 430, phase: 1.7 },
  { x: 40, y: 1.8, speed: 1 / 520, phase: 3.1 },
];
const BOAT = pad(['    |\\', '    | \\', '  __|__ \\__', '  \\_______/']);
const GRASS = '|\\/Y|';

export function seaScene({ w = 88, rows = 38, fps = 15 } = {}) {
  const pre = h('pre', { class: 'sea', 'aria-hidden': 'true', style: `height:${rows * 1.15}em` });
  const HORIZON = 8; // first water row
  const SHORE = 19; // resting waterline
  const QN = 15; // QR modules per side
  const QTOP = 21;
  const QLEFT = Math.floor((w - QN * 2) / 2);
  const SW_MAX = QTOP + QN; // furthest the swash runs up the sand
  const SUN_X = 68;
  const SUN_Y = 3;
  const PERIOD = 14000;
  const T_CRASH = 0.4; // big wave hits the shore
  const T_PEAK = 0.58; // swash at its highest, QR fully covered
  const T_END = 0.9; // water settled again

  const matrices = new Map();
  const matrixFor = (n) => {
    if (!matrices.has(n)) matrices.set(n, makeMatrix(QN, 4242 + n * 7919));
    if (matrices.size > 4) matrices.delete(matrices.keys().next().value);
    return matrices.get(n);
  };
  const crestRow = (ph, from, to) => (ph >= from && ph < to
    ? HORIZON + (SHORE - HORIZON) * Math.pow((ph - from) / (to - from), 1.35) : null);

  function frame(t) {
    const cyc = Math.floor(t / PERIOD);
    const ph = (t % PERIOD) / PERIOD;
    const qr = matrixFor(ph < T_PEAK ? cyc : cyc + 1);

    const big = crestRow(ph, 0, T_CRASH);
    const small = crestRow(ph, 0.62, 0.95);

    let sw = SHORE + 0.6 * Math.sin(t / 900);
    let retreating = false;
    if (ph >= T_CRASH && ph < T_PEAK) {
      const u = (ph - T_CRASH) / (T_PEAK - T_CRASH);
      sw = SHORE + (SW_MAX - SHORE) * (1 - (1 - u) * (1 - u));
    } else if (ph >= T_PEAK && ph < T_END) {
      const u = (ph - T_PEAK) / (T_END - T_PEAK);
      sw = SW_MAX - (SW_MAX - SHORE) * easeInOut(u);
      retreating = true;
    }
    const spray = ph >= T_CRASH - 0.02 && ph < T_CRASH + 0.11 ? (ph - (T_CRASH - 0.02)) / 0.13 : -1;

    // sprites drawn on top of the sky / water
    const sprites = new Map();
    const stamp = (art, ox, oy, cls) => {
      art.forEach((line, i) => {
        for (let k = 0; k < line.length; k++) {
          if (line[k] !== ' ') sprites.set(`${ox + k},${oy + i}`, [line[k], cls]);
        }
      });
    };
    for (const c of CLOUDS) stamp(c.art, Math.floor((c.x + t * c.speed) % (w + 30)) - 15, c.y, 'ky');
    for (const b of BIRDS) {
      const bx = Math.floor((b.x + t * b.speed) % (w + 10)) - 5;
      const by = Math.round(b.y + 1.1 * Math.sin(t / 900 + b.phase));
      const flap = Math.floor(t / 280 + b.phase) % 2 === 0;
      stamp([flap ? '\\v/' : '_^_'], bx, by, 'bird');
    }
    const boatX = Math.floor((10 + t / 1500) % (w + 20)) - 10;
    stamp(BOAT, boatX, HORIZON + 2 + Math.round(0.6 * Math.sin(t / 800)), 'boat');

    const lines = [];
    for (let y = 0; y < rows; y++) {
      let html = '';
      let cur = '';
      let buf = '';
      const put = (ch, cls) => {
        if (cls !== cur) {
          if (buf) html += cur ? `<span class="${cur}">${buf}</span>` : buf;
          cur = cls; buf = '';
        }
        buf += ch;
      };

      for (let x = 0; x < w; x++) {
        let ch = ' ';
        let cls = '';

        if (y < HORIZON) {
          // sun with slowly turning rays
          const dx = (x - SUN_X) / 2;
          const dy = y - SUN_Y;
          const r = Math.hypot(dx, dy);
          if (r < 2.5) { ch = r < 1.2 ? '@' : r < 1.9 ? 'O' : 'o'; cls = 'sun'; }
          else if (r < 6.4) {
            const ang = Math.atan2(dy, dx) + t / 7000;
            if (Math.sin(ang * 8) > 0.9) {
              const dir = Math.round((((Math.atan2(dy, dx) / (Math.PI / 4)) % 4) + 4) % 4) % 4;
              ch = ['-', '\\', '|', '/'][dir]; cls = 'ray';
            }
          }
        } else if (y <= sw) {
          if (y > SHORE) {
            // swash over the sand: bright edge, lace foam, thin film
            const dist = sw - y;
            if (retreating && dist < 1.4 && hash(x, y, Math.floor(t / 200)) > 0.5) {
              ch = 'oO.'[(hash(x, y, 4) * 3) | 0]; cls = 'f'; // bubbles left behind
            } else if (dist < 1.1) { ch = '%#*'[(hash(x, y, 3) * 3) | 0]; cls = 'f'; }
            else if (dist < 3.4) { ch = hash(x, y, Math.floor(t / 260)) > 0.45 ? ':' : '.'; cls = 'f'; }
            else { ch = hash(x, y, Math.floor(t / 300)) > 0.7 ? '~' : ' '; cls = 'w'; }
          } else {
            // open water: three wave trains, sun glints, whitecaps
            const d = (y - HORIZON) / (SHORE - HORIZON);
            const persp = Math.pow(d, 1.5);
            const v = Math.sin(persp * 22 - t / 700 + x * 0.06)
              + 0.6 * Math.sin(persp * 37 - t / 520 - x * 0.11)
              + 0.35 * Math.sin(persp * 61 - t / 330 + x * 0.3);
            if (v > 1.35) { ch = '~'; cls = 'w2'; }
            else if (v > 0.85) { ch = '-'; cls = 'w2'; }
            else if (v > 0.45) { ch = '-'; cls = 'w'; }
            else if (v > 0.1 && d > 0.15) { ch = '.'; cls = 'w'; }
            if (d > 0.7 && v > 1.0) { ch = hash(x, y, Math.floor(t / 400)) > 0.6 ? 'o' : '*'; cls = 'f'; }
            const half = 2 + d * 7;
            if (Math.abs(x - SUN_X) < half && v > -0.4
              && hash(x, y, Math.floor(t / 180)) < 0.55 * (1 - Math.abs(x - SUN_X) / half)) {
              ch = v > 0.5 ? '=' : '-'; cls = 'glint';
            }
            if (y === HORIZON) { ch = '_'; cls = 'w'; }

            for (const [cr0, scale] of [[big, 1], [small, 0.55]]) {
              if (cr0 === null) continue;
              const cr = cr0 + 0.9 * Math.sin(x * 0.17 + t / 700) * Math.min(1, d + 0.3);
              const dy = y - cr;
              const wd = (0.8 + 1.6 * d) * scale;
              if (dy >= -0.6 && dy < 0.6) { ch = '='; cls = 'c'; }
              else if (dy >= 0.6 && dy < wd + 1) { ch = '%#*:'[Math.min(3, Math.floor((dy - 0.6) * 1.4))]; cls = 'f'; }
              else if (dy < -0.6 && dy > -wd - 1) { ch = '~'; cls = 'w2'; }
            }
            if (spray >= 0 && SHORE - y < 8 * Math.sin(spray * Math.PI) + 1
              && hash(x, y, Math.floor(t / 110)) < 0.32 * (1 - spray) + 0.05) {
              ch = '\'`.*'[(hash(x, y, 9) * 4) | 0]; cls = 'f';
            }
          }
        } else {
          // sand, with the QR code printed in it
          const mx = Math.floor((x - QLEFT) / 2);
          const my = y - QTOP;
          if (mx >= 0 && mx < QN && my >= 0 && my < QN && qr.dark[my][mx]) {
            ch = qr.finder[my][mx] ? '@' : '#'; cls = qr.finder[my][mx] ? 'qf' : 'q';
          } else if (y - sw < 2.4 && (ph >= T_PEAK || ph < 0.05)) {
            ch = hash(x, y, 5) > 0.5 ? ':' : ';'; cls = 'wet'; // freshly wet sand
          } else if (y >= rows - 4 && (x < 9 || x > w - 10) && hash(x, y, 8) < 0.5 + (y - rows + 4) * 0.12) {
            ch = GRASS[(hash(x, y, 6) * GRASS.length) | 0]; cls = 'grass'; // dune grass
          } else if (hash(x, y, 7) > 0.994) {
            ch = 'o'; cls = 'pebble';
          } else if (hash(x, y) < 0.14) {
            ch = hash(x, y, 2) > 0.5 ? '.' : ','; cls = 'd';
          }
        }

        const sp = sprites.get(`${x},${y}`);
        if (sp && !(sp[1] === 'boat' && y > SHORE - 1)) { ch = sp[0]; cls = sp[1]; }
        put(ch, cls);
      }
      if (buf) html += cur ? `<span class="${cur}">${buf}</span>` : buf;
      lines.push(html);
    }
    pre.innerHTML = lines.join('\n');
  }

  if (reducedMotion()) {
    frame(PERIOD * 0.3);
  } else {
    frame(0);
    const t0 = performance.now();
    loop(pre, (now) => frame(now - t0), fps);
  }
  return pre;
}

// ---------------------------------------------------------------------------
// A thin strip of ASCII waves for the top of the footer
// ---------------------------------------------------------------------------
export function waveStrip({ cols = 260, rows = 3, fps = 9 } = {}) {
  const pre = h('pre', { class: 'wave-strip', 'aria-hidden': 'true', style: `height:${rows * 1.2}em` });
  const frame = (t) => {
    let out = '';
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const v = Math.sin(x * 0.11 + t / 900 + y * 1.3) + 0.5 * Math.sin(x * 0.27 - t / 650 + y * 2.1);
        out += y === 0 ? (v > 1.25 ? '_' : v > 0.9 ? '.' : ' ')
          : (v > 1.1 ? '~' : v > 0.5 ? '-' : v > 0 ? '.' : ' ');
      }
      out += '\n';
    }
    pre.textContent = out;
  };
  frame(0);
  if (!reducedMotion()) {
    const t0 = performance.now();
    loop(pre, (now) => frame(now - t0), fps);
  }
  return pre;
}
