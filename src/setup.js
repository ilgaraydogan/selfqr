import setupSql from '../db/setup.sql?raw';
import { currentLang } from './i18n.js';
import { h } from './util.js';
import { checkConnection } from './health.js';
import { repoInfo, UPSTREAM } from './repo.js';
import { footer } from './chrome.js';

// ---------------------------------------------------------------------------
// Texts (kept here so the wizard is self-contained)
// ---------------------------------------------------------------------------
const TX = {
  tr: {
    title: 'selfqr kurulumu',
    lead: 'Bu site henüz bir veritabanına bağlı değil. Aşağıdaki adımları sırayla izle; yaklaşık 10 dakika sürer, kart ya da ücret gerekmez.',
    repair_title: 'Kurulumda eksik bir adım var',
    repair_lead: 'Site Neon\'a bağlı ama kontrol bir adımda takıldı. Kırmızı işaretli adımı tamamla, sonra sayfayı yenile.',
    progress: (d, n) => `${d} / ${n} adım tamamlandı`,
    mark_done: 'Bu adımı yaptım', marked: 'Tamamlandı',
    copy: 'Kopyala', copied: 'Kopyalandı ✓',
    open: 'Aç',
    tip: 'İpucu', warn: 'Dikkat',
    s1_t: 'Ücretsiz Neon hesabı ve proje aç',
    s1_b: [
      'Neon Console\'u aç ve GitHub hesabınla giriş yap. Kart istemez.',
      '“New project”e bas. İsim olarak örneğin selfqr yaz.',
      'Region: sana en yakın bölgeyi seç (Türkiye için AWS Europe Central 1 – Frankfurt).',
      'Services listesinde “Better Auth”u aç (giriş sistemi). Postgres zaten açık.',
      '“Create project”e bas. Çıkan “agent prompt” penceresini kapatabilirsin.',
    ],
    s2_t: 'Data API\'yi Neon Auth ile aç',
    s2_b: [
      'Sol menüden Postgres database → Data API sayfasına gir.',
      '“Use Neon Auth” işaretli olsun. “Grant public schema access” gerekmez, izinleri kurulum SQL\'i verir.',
      '“Enable Data API”ye bas.',
      'Açılan sayfadaki API URL\'yi kopyala ve bir kenara koy. Aşağıdaki gibi görünür:',
    ],
    s2_warn: 'Bu adım 3. adımdan ÖNCE yapılmalı. Data API açılınca Neon “anonymous” ve “authenticated” rollerini oluşturur; kurulum SQL\'i bunlara ihtiyaç duyar.',
    s3_t: 'Veritabanını kur (tek tık SQL)',
    s3_b: [
      'Sol menüden Postgres database → SQL Editor\'a gir.',
      'Editördeki örnek metni sil, aşağıdaki SQL\'in tamamını kopyalayıp yapıştır.',
      '“Run”a bas. Sarı “does not exist, skipping” uyarıları normaldir.',
    ],
    s3_after: 'Sonra Data API sayfasına dönüp “Refresh schema cache”e bas. Yeni fonksiyonları API\'nin hemen görmesini sağlar.',
    s3_tip: 'Dosyayı tekrar çalıştırmak güvenlidir, sadece eksik olanları oluşturur.',
    s4_t: 'Bu siteyi Neon Auth\'a tanıt',
    s4_b: [
      'Sol menüden Settings → Better Auth\'a gir.',
      '“Domains” bölümündeki kutuya aşağıdaki adresi yapıştır ve “Add domain”e bas.',
    ],
    s4_tip: 'Sadece alan adı: sonunda /selfqr gibi bir yol olmamalı.',
    s5_t: 'Bağlantıyı test et',
    s5_b: ['2. adımda kopyaladığın API URL\'yi yapıştır ve test et. Her şey yeşilse GitHub adımına geç.'],
    s5_ph: 'https://ep-….apirest.….neon.tech/neondb/rest/v1',
    s5_btn: 'Bağlantıyı test et', s5_running: 'Test ediliyor…',
    chk_url: 'URL biçimi', chk_auth: 'Neon Auth (anonim token)', chk_schema: 'Kurulum SQL\'i ve şema önbelleği',
    why: {
      bad_format: 'Bu bir Neon Data API adresine benzemiyor. “.apirest.” içermeli ve “/rest/v1” ile bitmeli.',
      auth_disabled: 'Neon Auth bu projede açık değil. 2. adımda “Use Neon Auth” işaretli olmalı.',
      no_token: 'Neon Auth token vermedi. Data API sayfasında Neon Auth\'un açık olduğunu kontrol et.',
      network: 'Sunucuya ulaşılamadı. URL\'yi ve internet bağlantını kontrol et.',
      not_in_cache: 'API kurulum fonksiyonlarını görmüyor. 3. adımdaki SQL\'i çalıştırdığından emin ol, sonra Data API → “Refresh schema cache”e bas.',
      no_permission: 'Fonksiyon var ama izin yok. 3. adımdaki SQL\'i baştan sona tekrar çalıştır.',
      data_api_auth: 'Data API token\'ı reddetti. Data API\'yi “Use Neon Auth” ile açtığını kontrol et.',
    },
    ok_all: 'Her şey hazır! Şimdi bu adresi GitHub\'a gir.',
    s6_t: 'Adresi GitHub\'a gir',
    s6_b: [
      'Aşağıdaki linkle repo ayarlarında yeni bir değişken ekleme sayfasını aç.',
      'Name kutusuna aşağıdaki ismi, Value kutusuna API URL\'ni yapıştır ve “Add variable”a bas.',
    ],
    s6_link: 'Değişken ekleme sayfası',
    s6_tip: 'Bu bir “Variable”, “Secret” değil. API adresi gizli bir bilgi değildir; güvenliği veritabanı sağlar.',
    s7_t: 'Siteyi yeniden yayınla',
    s7_b: [
      'Değişken eklendikten sonra site yeniden derlenmeli. Aşağıdaki linki aç.',
      '“Run workflow” → yeşil “Run workflow” butonuna bas. Yaklaşık 1 dakika sürer.',
      'Bittiğinde bu sayfayı yenile; kurulum ekranı yerine giriş ekranı gelir.',
    ],
    s7_link: 'Yayın sayfası (Actions)',
    s7_warn: 'Pages ayarında Source “GitHub Actions” olmalı. Bu sayfayı görüyorsan zaten öyledir.',
    s8_t: 'Hesap aç ve sahiplen',
    s8_b: [
      'Sayfayı yenile ve “Hesap oluştur”a bas. Panele ilk giren hesap bu kurulumun sahibi olur.',
      '(Önerilir) Neon\'da Settings → Better Auth → “Sign-up with Email”i kapat. Sen giriş yapmaya devam edersin ama kimse yeni hesap açamaz.',
    ],
    s8_warn: 'Sahiplenmeden önce linki kimseyle paylaşma; ilk gelen sahip olur. Yanlış hesap sahiplenirse SQL Editor\'da şunu çalıştırıp sıfırlayabilirsin:',
    no_repo: 'Bu site GitHub Pages dışında açıldığı için repo linkleri bulunamadı. Linkler için repoyu aç:',
    readme: 'README\'de ekran görüntülü rehber',
  },
  en: {
    title: 'selfqr setup',
    lead: 'This site is not connected to a database yet. Follow the steps in order; it takes about 10 minutes and needs no card or payment.',
    repair_title: 'A setup step is missing',
    repair_lead: 'The site is connected to Neon, but the check got stuck at one step. Finish the step marked red, then reload.',
    progress: (d, n) => `${d} of ${n} steps done`,
    mark_done: 'I did this step', marked: 'Done',
    copy: 'Copy', copied: 'Copied ✓',
    open: 'Open',
    tip: 'Tip', warn: 'Important',
    s1_t: 'Create a free Neon account and project',
    s1_b: [
      'Open the Neon Console and sign in with GitHub. No card needed.',
      'Click “New project”. Name it, for example, selfqr.',
      'Region: pick the one closest to you.',
      'In the Services list, turn on “Better Auth” (sign-in). Postgres is already on.',
      'Click “Create project”. You can close the “agent prompt” dialog that follows.',
    ],
    s2_t: 'Enable the Data API with Neon Auth',
    s2_b: [
      'In the sidebar open Postgres database → Data API.',
      'Keep “Use Neon Auth” ticked. “Grant public schema access” is not needed; the setup SQL grants permissions.',
      'Click “Enable Data API”.',
      'Copy the API URL shown on the page and keep it. It looks like this:',
    ],
    s2_warn: 'Do this BEFORE step 3. Enabling the Data API creates the “anonymous” and “authenticated” roles the setup SQL needs.',
    s3_t: 'Set up the database (one SQL run)',
    s3_b: [
      'In the sidebar open Postgres database → SQL Editor.',
      'Delete the sample text, then copy and paste all of the SQL below.',
      'Click “Run”. Yellow “does not exist, skipping” notices are normal.',
    ],
    s3_after: 'Then go back to the Data API page and click “Refresh schema cache” so the API sees the new functions right away.',
    s3_tip: 'Running it again is safe; it only creates what is missing.',
    s4_t: 'Tell Neon Auth about this site',
    s4_b: [
      'In the sidebar open Settings → Better Auth.',
      'Paste the address below into the “Domains” box and click “Add domain”.',
    ],
    s4_tip: 'Domain only: no path such as /selfqr at the end.',
    s5_t: 'Test the connection',
    s5_b: ['Paste the API URL from step 2 and test it. When everything is green, go on to GitHub.'],
    s5_ph: 'https://ep-….apirest.….neon.tech/neondb/rest/v1',
    s5_btn: 'Test connection', s5_running: 'Testing…',
    chk_url: 'URL format', chk_auth: 'Neon Auth (anonymous token)', chk_schema: 'Setup SQL and schema cache',
    why: {
      bad_format: 'This does not look like a Neon Data API URL. It should contain “.apirest.” and end with “/rest/v1”.',
      auth_disabled: 'Neon Auth is not enabled for this project. Tick “Use Neon Auth” in step 2.',
      no_token: 'Neon Auth returned no token. Check that Neon Auth is enabled on the Data API page.',
      network: 'Could not reach the server. Check the URL and your connection.',
      not_in_cache: 'The API cannot see the setup functions. Make sure you ran the SQL in step 3, then click Data API → “Refresh schema cache”.',
      no_permission: 'The function exists but permissions are missing. Run the whole SQL from step 3 again.',
      data_api_auth: 'The Data API rejected the token. Check that the Data API was enabled with “Use Neon Auth”.',
    },
    ok_all: 'All set! Now add this URL to GitHub.',
    s6_t: 'Add the URL to GitHub',
    s6_b: [
      'Open the new repository variable page with the link below.',
      'Paste the name below into Name and your API URL into Value, then click “Add variable”.',
    ],
    s6_link: 'New variable page',
    s6_tip: 'This is a “Variable”, not a “Secret”. The API URL is not secret; the database enforces security.',
    s7_t: 'Redeploy the site',
    s7_b: [
      'After adding the variable the site must be rebuilt. Open the link below.',
      'Click “Run workflow” → the green “Run workflow” button. It takes about a minute.',
      'When it finishes, reload this page; you will see the sign-in screen instead of setup.',
    ],
    s7_link: 'Deploy page (Actions)',
    s7_warn: 'The Pages source must be “GitHub Actions”. If you can see this page, it already is.',
    s8_t: 'Create your account and claim the install',
    s8_b: [
      'Reload and click “Create account”. The first account to sign in becomes the owner.',
      '(Recommended) In Neon, Settings → Better Auth → turn off “Sign-up with Email”. You can still sign in, but nobody can register.',
    ],
    s8_warn: 'Do not share the link before you claim it; the first account wins. If the wrong account claimed it, reset with this in the SQL Editor:',
    no_repo: 'This site is not running on GitHub Pages, so repository links could not be worked out. Open the repo for links:',
    readme: 'Guide with screenshots in the README',
  },
};
const T = TX[currentLang] || TX.en;

// ---------------------------------------------------------------------------
// Small building blocks
// ---------------------------------------------------------------------------
function copyButton(getText, label = T.copy) {
  const btn = h('button', {
    type: 'button', class: 'btn btn-ghost btn-sm copy-btn',
    onclick: async () => {
      try {
        await navigator.clipboard.writeText(typeof getText === 'function' ? getText() : getText);
      } catch {
        // Fallback for browsers without clipboard permission
        const ta = h('textarea', { value: typeof getText === 'function' ? getText() : getText, style: 'position:fixed;opacity:0' });
        document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }
      btn.textContent = T.copied;
      btn.classList.add('is-copied');
      setTimeout(() => { btn.textContent = label; btn.classList.remove('is-copied'); }, 1600);
    },
  }, label);
  return btn;
}

function codeLine(text, { label } = {}) {
  return h('div', { class: 'code-line' },
    label ? h('span', { class: 'code-label' }, label) : null,
    h('code', {}, text),
    copyButton(text));
}

function codeBlock(text, { maxHeight = 260, filename } = {}) {
  return h('div', { class: 'code-block' },
    h('div', { class: 'code-head' },
      h('span', {}, filename || ''),
      copyButton(text)),
    h('pre', { style: `max-height:${maxHeight}px` }, h('code', {}, text)));
}

function note(kind, ...content) {
  return h('div', { class: `note note-${kind}` }, h('strong', {}, kind === 'warn' ? T.warn : T.tip), ' ', ...content);
}

function linkButton(href, label, primary = false) {
  return h('a', { class: `btn ${primary ? 'btn-primary' : 'btn-ghost'} btn-sm`, href, target: '_blank', rel: 'noopener' }, label, ' ↗');
}

function list(items) {
  return h('ol', { class: 'substeps' }, items.map((x) => h('li', {}, x)));
}

// ---------------------------------------------------------------------------
// Wizard
// ---------------------------------------------------------------------------
const STORE_KEY = 'selfqr.setup.v1';
function loadState() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
}
function saveState(s) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch { /* private mode */ }
}

/**
 * @param {HTMLElement} root
 * @param {{ configuredUrl?: string, failedStep?: string }} opts
 *   configuredUrl – set when the site already has a URL but the health check failed
 */
export function renderSetup(root, opts = {}) {
  const repo = repoInfo();
  const state = loadState();
  if (opts.configuredUrl) state.url = opts.configuredUrl;
  const origin = location.origin;

  const steps = [];
  const progressText = h('span', {});
  const progressBar = h('i', {});

  function updateProgress() {
    const done = steps.filter((s) => s.done).length;
    progressText.textContent = T.progress(done, steps.length);
    progressBar.style.width = `${Math.round((done / steps.length) * 100)}%`;
  }

  function step(id, title, body) {
    const s = { id, done: !!state.done?.[id] };
    const doneBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm' });
    const card = h('section', { class: 'step', id: `step-${id}` });
    const num = h('span', { class: 'step-num' });
    const setDone = (v) => {
      s.done = v;
      card.classList.toggle('done', v);
      doneBtn.textContent = v ? `✓ ${T.marked}` : T.mark_done;
      state.done = { ...(state.done || {}), [id]: v };
      saveState(state);
      updateProgress();
    };
    doneBtn.addEventListener('click', () => setDone(!s.done));
    card.append(
      h('header', { class: 'step-head' }, num, h('h2', {}, title)),
      h('div', { class: 'step-body' }, ...body, h('div', { class: 'step-foot' }, doneBtn)),
    );
    s.card = card;
    s.num = num;
    s.setDone = setDone;
    steps.push(s);
    return s;
  }

  const sampleUrl = 'https://ep-cool-name-123456.apirest.c-2.eu-central-1.aws.neon.tech/neondb/rest/v1';

  // --- Step 5: live test ---------------------------------------------------
  const urlInput = h('input', { type: 'url', placeholder: T.s5_ph, value: state.url || '', spellcheck: false, autocomplete: 'off' });
  const results = h('ul', { class: 'checks' });
  const testBtn = h('button', { type: 'button', class: 'btn btn-primary' }, T.s5_btn);
  const valueLine = h('div', {});

  function renderValueLine() {
    const v = (urlInput.value || '').trim().replace(/\/+$/, '');
    valueLine.replaceChildren(v ? codeLine(v, { label: 'Value' }) : h('p', { class: 'muted small' }, '← 5'));
  }

  async function runTest() {
    const v = urlInput.value.trim();
    state.url = v.replace(/\/+$/, '');
    saveState(state);
    renderValueLine();
    testBtn.disabled = true;
    testBtn.textContent = T.s5_running;
    results.replaceChildren();
    const res = await checkConnection(v);
    const labels = { url: T.chk_url, auth: T.chk_auth, schema: T.chk_schema };
    for (const id of ['url', 'auth', 'schema']) {
      const r = res.steps.find((x) => x.id === id);
      const status = !r ? 'skip' : r.ok ? 'ok' : 'fail';
      results.append(h('li', { class: `check check-${status}` },
        h('span', { class: 'check-icon', 'aria-hidden': 'true' }, status === 'ok' ? '✓' : status === 'fail' ? '✕' : '–'),
        h('span', {}, labels[id]),
        r && !r.ok ? h('p', { class: 'check-why' }, T.why[r.reason] || r.reason) : null));
    }
    if (res.ok) {
      results.append(h('li', { class: 'check-all' }, T.ok_all));
      for (const s of steps.slice(0, 5)) s.setDone(true);
      document.getElementById('step-github')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    testBtn.disabled = false;
    testBtn.textContent = T.s5_btn;
  }
  testBtn.addEventListener('click', runTest);
  urlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') runTest(); });
  urlInput.addEventListener('input', renderValueLine);
  renderValueLine();

  // --- Build steps -----------------------------------------------------------
  step('neon', T.s1_t, [
    list(T.s1_b),
    h('div', { class: 'row wrap-left' }, linkButton('https://console.neon.tech/signup', 'Neon Console', true)),
  ]);

  step('dataapi', T.s2_t, [
    list(T.s2_b),
    h('div', { class: 'code-line example' }, h('code', {}, sampleUrl)),
    note('warn', T.s2_warn),
  ]);

  step('sql', T.s3_t, [
    list(T.s3_b),
    codeBlock(setupSql, { filename: 'db/setup.sql' }),
    note('warn', T.s3_after),
    note('tip', T.s3_tip),
  ]);

  step('domain', T.s4_t, [
    list(T.s4_b),
    codeLine(origin),
    note('tip', T.s4_tip),
  ]);

  step('test', T.s5_t, [
    list(T.s5_b),
    h('div', { class: 'test-row' }, urlInput, testBtn),
    results,
  ]);

  step('github', T.s6_t, [
    list(T.s6_b),
    codeLine('NEON_DATA_API_URL', { label: 'Name' }),
    valueLine,
    repo ? h('div', { class: 'row wrap-left' }, linkButton(repo.newVariable, T.s6_link, true)) : null,
    note('tip', T.s6_tip),
  ]);

  step('deploy', T.s7_t, [
    list(T.s7_b),
    repo ? h('div', { class: 'row wrap-left' }, linkButton(repo.deploy, T.s7_link, true), linkButton(repo.pages, 'Settings → Pages')) : null,
    note('tip', T.s7_warn),
  ]);

  step('account', T.s8_t, [
    list(T.s8_b),
    note('warn', T.s8_warn),
    codeLine('delete from public.selfqr_owner;'),
  ]);

  steps.forEach((s, i) => { s.num.textContent = String(i + 1); s.setDone(s.done); });

  // Highlight a failing step when the live site is misconfigured
  if (opts.failedStep) {
    const target = { auth: 'dataapi', schema: 'sql', url: 'github' }[opts.failedStep] || opts.failedStep;
    const s = steps.find((x) => x.id === target);
    if (s) {
      s.setDone(false);
      s.card.classList.add('failed');
      requestAnimationFrame(() => s.card.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }

  const header = h('header', { class: 'setup-head' },
    h('a', { class: 'brand', href: repo?.url || UPSTREAM, target: '_blank', rel: 'noopener' },
      h('span', { class: 'brand-mark', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')),
      h('span', {}, 'selfqr')),
    h('h1', {}, opts.configuredUrl ? T.repair_title : T.title),
    h('p', { class: 'muted' }, opts.configuredUrl ? T.repair_lead : T.lead),
    h('div', { class: 'progress' }, h('div', { class: 'progress-bar' }, progressBar), progressText),
    !repo ? h('p', { class: 'small muted' }, T.no_repo, ' ', h('a', { href: UPSTREAM, target: '_blank', rel: 'noopener' }, UPSTREAM)) : null,
  );

  root.replaceChildren(h('main', { class: 'setup wrap' },
    header,
    ...steps.map((s) => s.card),
    h('p', { class: 'setup-foot muted small' },
      h('a', { href: `${repo?.url || UPSTREAM}#readme`, target: '_blank', rel: 'noopener' }, T.readme, ' ↗'))),
  footer());
  updateProgress();

  if (opts.configuredUrl) runTest();
}
