# selfqr

**Kendi dinamik QR oluşturucun. Sunucu yok, alan adı yok, ücret yok.**
*Your own dynamic QR generator. No server, no domain, no cost.* — [English below](#english)

QR'ı bir kere bas, içeriğini istediğin zaman değiştir. Kullanım limiti, son kullanma tarihi, okutma sayacı, ortada kendi logon.
Site **GitHub Pages**'te, veriler senin ücretsiz **Neon** Postgres veritabanında durur.

<p align="center">
  <img src="docs/screenshot-create.png" alt="selfqr panel" width="720">
</p>

## Özellikler

- **5 QR tipi:** Metin (kalın, italik, liste), Web sitesi, VCard (rehbere ekle), Toplantı (takvime ekle), Uygulama (iPhone'u App Store'a, Android'i Google Play'e yönlendirir)
- **Dinamik:** QR'ın içinde sadece kısa bir link var. Hedefi sonradan değiştirirsen basılı QR da yeni yere gider.
- **Kullanım limiti ve son kullanma tarihi**, **okutma sayacı**
- **Ortada logo**, QR rengi ve arka planı. PNG ve SVG indirme.
- **Panele sadece sen girersin.** İlk giriş yapan hesap kurulumun sahibi olur.
- **DataGrip / psql** ile kendi veritabanına doğrudan bağlanabilirsin.
- Türkçe ve İngilizce arayüz (tarayıcı diline göre)

## Nasıl çalışıyor?

```
 QR okutulur ──► kullaniciadin.github.io/selfqr/r/?kod   (GitHub Pages, statik sayfa)
                         │
                         ▼  HTTPS
                 Neon Data API ──► selfqr_resolve('kod')  (limit, süre, sayaç)
                         │
                         ▼
                 hedefe yönlendir / kartı göster
```

Arada senin yönettiğin bir sunucu yok. Neon'un Data API'si veritabanını doğrudan HTTPS ile açıyor. Güvenliği Postgres'in kendisi sağlıyor: QR okutan kişi tabloyu göremez, sadece `selfqr_resolve` fonksiyonunu çağırabilir. Panel ise satır düzeyinde güvenlik (RLS) ile sadece sahibine açık.

---

## Kurulum (yaklaşık 10 dakika)

### 1. Repoyu fork'la

Sağ üstteki **Fork** butonuna bas. Repo adını değiştirebilirsin, site adresi ona göre olur.

Sonra fork'ladığın repoda **Actions** sekmesine gir ve **I understand my workflows, go ahead and enable them** butonuna bas. GitHub, fork'lanan repolarda otomasyonları güvenlik için kapalı başlatır. Bu adım atlanırsa site hiç yayınlanmaz.

### 2. Ücretsiz Neon projesi aç

1. [console.neon.tech](https://console.neon.tech) adresinden kayıt ol (GitHub ile giriş yeterli, kart istemiyor).
2. **New project** → bir isim ver → sana yakın bir bölge seç (ör. *AWS Europe Central (Frankfurt)*) → **Create**.

### 3. Data API'yi ve Neon Auth'u aç

1. Projende soldan **Data API**'ye gir.
2. **Use Neon Auth** kutusunu işaretle. *Grant public schema access* kutusu **gerekmez**, izinleri kurulum dosyası veriyor.
3. **Enable Data API**'ye bas.
4. Çıkan **API URL**'yi kopyala. Şuna benzer:
   `https://ep-xxxx.apirest.c-2.eu-central-1.aws.neon.tech/neondb/rest/v1`

### 4. Veritabanını kur

1. Soldan **SQL Editor**'a gir.
2. Bu repodaki [`db/setup.sql`](db/setup.sql) dosyasının tamamını kopyalayıp yapıştır → **Run**.
3. **Data API** sayfasına dönüp **Refresh schema cache**'e bas. Böylece API yeni fonksiyonları hemen görür.

Dosyayı tekrar çalıştırmak güvenlidir, sadece eksik olanları oluşturur. 3. adım (Data API) yapılmadan çalıştırılırsa ne yapman gerektiğini söyleyen bir hatayla durur.

### 5. Siteni Neon Auth'a tanıt

**Settings → Better Auth → Domains → Add domain** kısmına sitenin adresini ekle (sadece alan adı, sonunda `/selfqr` olmadan):

```
https://KULLANICI_ADIN.github.io
```

### 6. GitHub'da ayarları yap

Fork'ladığın repoda:

1. **Settings → Secrets and variables → Actions → Variables** sekmesi → **New repository variable**
   - Name: `NEON_DATA_API_URL`
   - Value: 3. adımda kopyaladığın API URL
2. **Settings → Pages → Build and deployment → Source:** **GitHub Actions**
3. **Actions** sekmesi → **Deploy to GitHub Pages** → **Run workflow**. Değişkeni ekledikten sonra bu adım şart: site değişkeni sadece derlenirken okur.

Birkaç dakika sonra siten `https://KULLANICI_ADIN.github.io/selfqr/` adresinde hazır olur.

> **Kolay yol:** Site henüz bağlı değilken açarsan, bu adımların hepsini kopyala butonlarıyla, senin repo linklerinle ve canlı **bağlantı testi**yle gösteren bir kurulum sihirbazı çıkar. Kurulumda bir şey eksik kalırsa da site hangi adımın eksik olduğunu kırmızıyla gösterir. Kurulumdan sonra da sihirbazı görmek istersen adresin sonuna `?setup` ekle (ör. `https://KULLANICI_ADIN.github.io/selfqr/?setup`).

### 7. Sahiplen

Siteyi aç → **Hesap oluştur** → e-posta ve şifre gir. Panele ilk giren hesap kurulumun sahibi olur, başka hesaplar hiçbir şey göremez ve değiştiremez.

### 8. (Önerilir) Yeni kayıtları kapat

Neon'da **Settings → Better Auth → Sign-up with Email** anahtarını kapat. Sen giriş yapmaya devam edersin ama kimse yeni hesap açamaz.

Bitti. 🎉

## Güvenlik nasıl sağlanıyor?

Kod açık ama veri açık değil. QR'lar, hesaplar ve şifreler repoda değil, senin Neon veritabanında. Sitedeki API adresi bir şifre değil; kimin neye erişeceğine Postgres karar veriyor:

- QR okutan kişi Neon Auth'tan kısa ömürlü **anonim** bir token alır. Bu token sadece `selfqr_resolve('kod')` fonksiyonunu çalıştırabilir, tabloyu okuyamaz.
- Giriş yapan diğer hesaplar için satır güvenliği (RLS) boş sonuç döner; sadece sahip görebilir ve değiştirebilir.
- Şifreleri Neon Auth (Better Auth) hash'leyerek saklar; selfqr şifrelere hiç dokunmaz.

---

## DataGrip ile bağlanmak

Neon'da projende **Connect** butonuna bas, bağlantı bilgilerini (host, kullanıcı, şifre) DataGrip'te yeni bir **PostgreSQL** bağlantısına gir. SSL modunu `require` yap. Tablolar:

| Tablo | Ne var? |
|---|---|
| `qr_codes` | QR'lar: kod, tip, içerik (`payload`), limit, son tarih, okutma sayısı |
| `selfqr_settings` | Logo ve renkler |
| `selfqr_owner` | Kurulumun sahibi olan hesabın kimliği |

## Ücretsiz plan yeter mi?

Fazlasıyla. Neon'un ücretsiz planı proje başına 1 GB depolama veriyor, kart istemiyor ve limit aşılsa bile ücret çıkarmıyor. Veritabanı 5 dakika boşta kalınca uyur, okutulduğunda yarım saniyenin altında kendiliğinden uyanır. GitHub Pages da açık repolar için ücretsizdir.

## Yerelde geliştirme

```bash
npm install
cp .env.example .env.local   # API URL'ni yaz
npm run dev
```

`localhost` adresleri Neon Auth'ta önceden izinlidir.

## Sorun giderme

- **Site hiç açılmıyor (404):** Fork'ta Actions etkinleştirilmemiş ya da Pages kaynağı "GitHub Actions" değil. 1. ve 6. adımlara bak.
- **Site kurulum rehberini gösteriyor:** `NEON_DATA_API_URL` değişkeni yok ya da yanlış. Değişkeni düzeltip workflow'u yeniden çalıştır.
- **Giriş yapamıyorum / "invalid origin":** 5. adımdaki domain eksik.
- **QR okutunca "açılamadı" diyor / "Could not find the function" hatası:** `db/setup.sql` çalıştırılmamış ya da API henüz görmüyor. SQL'i çalıştır, sonra Data API → **Refresh schema cache**.
- **"Data API is not enabled yet" hatası:** SQL'den önce Data API'yi **Use Neon Auth** ile aç (3. adım).
- **Değişkeni ekledim ama site hâlâ kurulum ekranında:** Workflow'u yeniden çalıştır (6. adım, 3. madde).
- **"Bu kurulumun sahibi başka biri":** Başka bir hesapla sahiplenilmiş. Sahipliği sıfırlamak için SQL Editor'da `delete from selfqr_owner;` çalıştır.

---

<a id="english"></a>

## English

selfqr is a self-hosted, serverless dynamic QR code generator. The site runs on **GitHub Pages**; your data lives in your own free **Neon** Postgres database, accessed directly from the browser through the Neon Data API. Postgres permissions and row-level security keep it safe: scanners can only call the `selfqr_resolve` function, and only the owner can see or change QR codes.

**Features:** text / website / vCard / meeting / app-store QR types, editable targets, usage limits, expiry dates, scan counts, center logo, PNG/SVG export, owner-only panel, English and Turkish UI.

### Setup (~10 minutes)

1. **Fork** this repo, then open the **Actions** tab of your fork and click **I understand my workflows, go ahead and enable them** (GitHub disables workflows in forks by default; without this the site is never deployed).
2. Create a free project at [console.neon.tech](https://console.neon.tech).
3. **Data API** → tick **Use Neon Auth** → **Enable Data API** → copy the **API URL**.
4. **SQL Editor** → paste [`db/setup.sql`](db/setup.sql) → **Run**, then **Data API → Refresh schema cache**.
5. **Settings → Better Auth → Domains** → add `https://YOUR_USERNAME.github.io` (no path).
6. In your fork: **Settings → Secrets and variables → Actions → Variables** → add `NEON_DATA_API_URL` = your API URL. Then **Settings → Pages → Source: GitHub Actions**, and run the **Deploy to GitHub Pages** workflow (needed after adding the variable). Opening the site before it is configured shows a setup wizard with copy buttons, links to your own fork and a live connection test.
7. Open `https://YOUR_USERNAME.github.io/selfqr/`, create an account. The first account to sign in becomes the owner.
8. (Recommended) In Neon, **Settings → Better Auth**, turn off **Sign-up with Email** so nobody else can register.

**Security:** the code is public, your data is not. Scanners get a short-lived anonymous token from Neon Auth that can only run `selfqr_resolve`; row-level security hides everything from any account except the owner; passwords are hashed by Neon Auth.

Connect with DataGrip or psql using the connection details from Neon's **Connect** button.

## License

[MIT](LICENSE)
