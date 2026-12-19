// Dev-only preview data (http://localhost:5173/?demo). Lets you click through
// the panel without a Neon database. Never included in production builds.
export function createDemo() {
  const day = 86400000;
  const iso = (offset) => new Date(Date.now() + offset * day).toISOString();
  let seq = 10;

  const rows = [
    { id: '1', code: 'k3Fx9aQm', name: 'Kafe menüsü', type: 'url', payload: { url: 'https://example.com/menu' }, use_logo: true, max_uses: null, expires_at: null, is_active: true, scan_count: 1284 },
    { id: '2', code: 'Zp7Rt2Wd', name: 'Ayşe Demir — kartvizit', type: 'vcard', payload: { fullname: 'Ayşe Demir', org: 'Demir Tasarım', title: 'Kurucu', email: 'ayse@example.com', mobile: '+90 532 000 00 00', website: 'https://example.com' }, use_logo: true, max_uses: null, expires_at: null, is_active: true, scan_count: 312 },
    { id: '3', code: 'Hm4Ns8Vb', name: 'Yaz konseri bileti', type: 'meeting', payload: { title: 'Yaz Konseri', organizer: 'Kadıköy Sahne', start: iso(12), location: 'Kadıköy, İstanbul', agenda: 'Kapılar 19:00\nKonser 20:30' }, use_logo: false, max_uses: 500, expires_at: iso(12), is_active: true, scan_count: 487 },
    { id: '4', code: 'Qe6Cy3Lj', name: 'Mobil uygulama', type: 'appstore', payload: { appname: 'Notlarım', ios: 'https://apps.apple.com/app/id1', android: 'https://play.google.com/store/apps/details?id=x' }, use_logo: true, max_uses: null, expires_at: iso(60), is_active: true, scan_count: 96 },
    { id: '5', code: 'Td9Bw5Gk', name: 'Eski kampanya', type: 'url', payload: { url: 'https://example.com/kampanya' }, use_logo: false, max_uses: 200, expires_at: iso(-20), is_active: true, scan_count: 200 },
    { id: '6', code: 'Ux2Pa7Rn', name: 'Duyuru metni', type: 'text', payload: { html: '<b>Ofis tatilde</b><br>1-15 Ağustos arası kapalıyız.' }, use_logo: false, max_uses: null, expires_at: null, is_active: false, scan_count: 18 },
  ].map((r) => ({ ...r, last_scanned_at: null, created_at: iso(-30), updated_at: iso(-2) }));

  let settings = { logo_data_url: null, fg_color: '#111111', bg_color: '#ffffff' };
  const wait = (v) => new Promise((r) => setTimeout(() => r(v), 120));

  const demoAuth = {
    session: () => wait({ session: { id: 'demo' }, user: { name: 'Demo' } }),
    signIn: () => wait({}),
    signUp: () => wait({}),
    signOut: () => wait({}),
  };
  const demoClaimOwner = () => wait('owner');
  const demoQrs = {
    list: () => wait([...rows]),
    get: (id) => wait(rows.find((r) => r.id === id) || null),
    create: (row) => {
      const r = { ...row, id: String(++seq), scan_count: 0, last_scanned_at: null, created_at: iso(0), updated_at: iso(0) };
      rows.unshift(r);
      return wait(r);
    },
    update: (id, row) => {
      const r = rows.find((x) => x.id === id);
      Object.assign(r, row, { updated_at: iso(0) });
      return wait(r);
    },
    remove: (id) => {
      rows.splice(rows.findIndex((x) => x.id === id), 1);
      return wait();
    },
  };
  const demoSettings = {
    get: () => wait({ ...settings }),
    save: (s) => { settings = { ...s }; return wait(); },
  };
  return { demoAuth, demoClaimOwner, demoQrs, demoSettings };
}
