# elektrikverileri.com — Power Plant Generation Dashboard

Plant-level hourly electricity generation from the **EPİAŞ Transparency Platform**: search,
charts, capacity factors and Excel/CSV downloads. A single-page, open-source tool.

🔗 **[elektrikverileri.com](https://elektrikverileri.com)** · English / Turkish interface

> 🇹🇷 **Bu belgenin Türkçesi için: [aşağıya bakın](#turkce).**

---

## 🔒 Privacy: you don't sign in, and nothing about you is stored

**In short:** you don't need an account and you don't enter any credentials. The site asks a
small relay server for the data, the relay fetches it from the EPİAŞ Transparency Platform using
a single account held by Ember, and the numbers come back to your browser. No cookies, no
sign-in, and nothing about you is stored anywhere. Usage analytics are **switched off on this
site**; point 5 under *Verify* lists the three externally hosted files the page does load.

| Data | Where it lives | For how long |
|---|---|---|
| Anything identifying you | **Nowhere** — you never sign in | — |
| Language/theme preference | Your own browser (localStorage) | Until you clear it |
| Plant list & generation summaries | Your own browser (local cache) | Until you clear it |
| Public generation data | Shared cache on the relay | 1 hour (recent) / 30 days (past) |
| Ember's EPİAŞ credentials | Cloudflare's encrypted secret store | Never in the code or this repo |

The relay signs in to EPİAŞ with Ember's own account. That session key is held in memory only and
is never written to the cache, so it can never be served to anyone. Cached entries hold public
EPİAŞ generation data and their cache key contains no user or session information.

Your IP address is processed transiently for rate limiting (a counter held for at most 60
seconds) and is never stored.

---

## How it works

```
   Your browser              Cloudflare Worker                EPİAŞ
 ┌──────────────┐   HTTPS   ┌──────────────────┐  HTTPS  ┌──────────────┐
 │ elektrik-    │ ────────▶ │   relay server   │ ──────▶ │ Transparency │
 │ verileri.com │ ◀──────── │ (forwards only)  │ ◀────── │  Platform    │
 └──────────────┘           └──────────────────┘         └──────────────┘
   ▲ all computation          ▲ stores nothing             ▲ source of data
     happens here               (no storage at all)          (your account)
```

**Why is there a relay at all?** Browsers cannot call the EPİAŞ API directly because of
cross-origin (CORS) restrictions. So a very small Cloudflare Worker sits in between and does
nothing but forward the request. Its complete source is in this repository:
[`worker.js`](worker.js) — 122 lines, no dependencies.

**Whose data is it?** Yours. Everyone queries with their own EPİAŞ Transparency account and
their own quota. There is no shared service account, which is precisely why we have no need to
keep your credentials.

---

## How a query is served

1. You pick a plant and a date range. No sign-in, no account.
2. Your browser asks the relay for that data over HTTPS.
3. If another visitor already asked for the same thing, the relay answers from its cache and
   EPİAŞ is not contacted at all.
4. Otherwise the relay fetches it from EPİAŞ using Ember's account and caches the result —
   1 hour for ranges covering the last 10 days (EPİAŞ revises recent data), 30 days for older
   ranges, which never change.
5. The numbers reach your browser. Nothing about the request is written down.

---

## What is stored in your browser

Four things, all of which stay **on your device** and are never transmitted. None of them
contain personal information:

| Key | Contents | Purpose |
|---|---|---|
| `evLang` | `tr` or `en` | Your language preference |
| `evTheme` | `light` or `dark` | Your theme preference |
| `evPlants` | Power plant list (public data) | Avoids re-fetching on every visit; refreshed daily |
| `evCf:<plantId>:<year>` | Annual generation totals (public data) | Speeds up the capacity factor table |

**To clear them:** use "delete site data" for this site in your browser settings. On a shared
computer, we recommend using a private/incognito window.

**No cookies are used** — which is also why there is no cookie consent banner.

---

## What the relay server does and does not do

The entire source of `worker.js` is in this repository and can be read line by line.

**It does:**
- `/login` → forwards your email and password to EPİAŞ and returns the session key to your browser.
- `/epias` → forwards requests to exactly **two** EPİAŞ endpoints (plant list, real-time
  generation). Everything else is refused (allowlist).
- Sets `Cache-Control: no-store` on responses.
- Answers only requests coming from this project's own pages.

**It does not:**
- Have **any storage binding at all** — no database, no files, no KV, no R2. There is nowhere
  for it to write.
- **Log** emails, passwords, session keys or query contents.
- Keep user profiles, cookies, sessions or analytics.

**One honest exception — transient processing:** to slow down password-guessing attacks,
`/login` keeps an **IP address and a counter** in the worker's volatile memory for **up to 60
seconds** (to block more than 8 attempts per minute). It is never written to disk, it disappears
by itself, and it is used for nothing else.

---

## Don't take our word for it — verify

1. **All source code is here.** The site is a single file ([`index.html`](index.html)); the
   relay is 122 lines ([`worker.js`](worker.js)). No build step, no dependencies, nothing hidden.
2. **Watch the network traffic.** Press `F12` → **Network**. You will see every request the page
   makes: `licenses.json` (served from this site itself), `/mode` and `/epias` on the relay, and
   the three third-party files listed in point 5. **Nothing else leaves your browser.**
3. **Inspect the storage.** `F12` → **Application** → **Local Storage**: you will find only the
   four keys listed above — no email, no password.
4. **The browser already enforces it.** The page ships a Content Security Policy whose
   `connect-src` permits only our own origin, the relay and Umami's endpoints — and Umami is
   switched off on this domain, so in practice the data goes to our own origin and the relay.
   Any other address is **technically unreachable**, even if the code had a flaw.
5. **Third-party files — and what they can and cannot see.** Three files on the page are not
   hosted here:
   - the **Poppins** typeface from Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`),
     used by the Ember Labs design;
   - **`@iframe-resizer/child`** from jsDelivr, which lets the Ember Labs page size the frame
     this tool sits in;
   - **Umami's** analytics script from `cloud.umami.is`.

   Those servers see what any server hosting a file sees: your IP address, your browser's user
   agent and the address of the page that asked for the file. They are not sent anything else.

   **Umami records nothing on this site.** Its tag carries
   `data-domains="ember-labs-org.github.io"`, so on `elektrikverileri.com` the tracker is
   inactive — we checked by calling its `track()` function in the browser and watching the
   network: **zero** requests left the page. The analytics belong to the copy of this tool
   published on Ember Labs. There is still no ad network, no Google Analytics, no pixels and no
   error-reporting service, and the tracking code itself
   ([`analytics.js`](analytics.js)) only reads which buttons you press — never what you type.
6. **Self-host it.** You are free to clone this repository and run it on your own domain with
   your own relay; setup steps are in [`KURULUM.md`](KURULUM.md) (in Turkish). A local stand-in
   for the relay is included for development ([`yerel-test-proxy.py`](yerel-test-proxy.py)).

---

## Transparency about infrastructure providers

There is one data-processing point outside our control: the site is hosted on **GitHub Pages**
and the relay runs on **Cloudflare Workers**. Both companies may keep standard connection logs
(IP address, timestamp, requested URL) as part of their infrastructure. We have no access to
those logs, they are not part of this project's code, and they are governed by those companies'
own privacy policies.

Likewise, EPİAŞ may record the queries made with your own account in their systems — exactly as
they would if you used the EPİAŞ website directly.

---

## Security measures

- **HTTPS end to end** — enforced on both the site and the relay. The site's certificate comes
  from Let's Encrypt (renewed automatically by GitHub Pages); the relay's is managed by Cloudflare.
- **Content Security Policy** — the page may only talk to its own origin and the relay.
- **Endpoint allowlist** — the relay forwards to two EPİAŞ endpoints only.
- **Origin allowlist** — the relay answers only this project's pages.
- **Rate limiting** — 120 data requests per minute per visitor; caching means repeat queries never reach EPİAŞ.
- **No storage** — data that is never kept cannot leak.

If you find a security issue, please open an **issue** in this repository (a note that you have
found something is enough to start a private conversation).

---

## Data source and disclaimer

**DATA: EPİAŞ TRANSPARENCY PLATFORM** | All visuals, charts and data presented here are for
information purposes only. Neither Enerji Piyasaları İşletme A.Ş. nor
https://elektrikverileri.com accepts any legal liability for any loss or damage that may arise
from the said data. All content and data presented may be reproduced and used provided that the
source is cited.

Capacity figures come from the EPDK licence list. This is **not an official EPİAŞ/EPDK website**.
The generation figures shown are "real-time generation" data and are not the basis for settlement.

---

## Files in this repository

| File | Description |
|---|---|
| `index.html` | The entire site (single file, no dependencies) |
| `worker.js` | Cloudflare Worker — source of the relay server |
| `licenses.json` | Capacity table generated from the EPDK licence list |
| `KURULUM.md` | Setup guide from scratch, in Turkish (Cloudflare + GitHub Pages + DNS) |
| `yerel-test-proxy.py` | Python stand-in for the relay, for local development |
| `CNAME` | GitHub Pages custom domain setting |

---
---

<a id="turkce"></a>

# 🇹🇷 Türkçe

## elektrikverileri.com — Santral Üretim Paneli

EPİAŞ Şeffaflık Platformu verisiyle **santral bazlı saatlik elektrik üretimi**: arama, grafik,
kapasite faktörü ve Excel/CSV indirme. Tek sayfalık, açık kaynak bir araç.

🔗 **[elektrikverileri.com](https://elektrikverileri.com)** · İngilizce / Türkçe arayüz

## 🔒 Gizlilik: giriş yapmıyorsunuz, hakkınızda hiçbir şey saklanmıyor

**Özet:** Hesaba ihtiyacınız yok, hiçbir kimlik bilgisi girmiyorsunuz. Site veriyi küçük bir
aracı sunucudan istiyor; aracı sunucu EPİAŞ Şeffaflık Platformu'ndan Ember'a ait tek bir hesapla
çekip tarayıcınıza dönüyor. Çerez yok, giriş yok ve hakkınızda hiçbir şey hiçbir yerde
saklanmıyor. Kullanım analitiği **bu sitede kapalı**; sayfanın dışarıdan yüklediği üç dosya
*Doğrulayın* bölümünün 5. maddesinde tek tek sayılıyor.

| Veri | Nerede | Ne kadar süreyle |
|---|---|---|
| Sizi tanımlayan herhangi bir bilgi | **Hiçbir yerde** — giriş yapmıyorsunuz | — |
| Dil/tema tercihiniz | Kendi tarayıcınız (localStorage) | Siz silene kadar |
| Santral listesi & üretim özetleri | Kendi tarayıcınız (önbellek) | Siz silene kadar |
| Kamuya açık üretim verisi | Aracı sunucudaki ortak önbellek | 1 saat (yakın) / 30 gün (geçmiş) |
| Ember'ın EPİAŞ kimlik bilgileri | Cloudflare şifreli secret deposu | Kodda ve bu depoda asla |

Aracı sunucu EPİAŞ'a Ember'ın kendi hesabıyla giriş yapar. Bu oturum anahtarı yalnızca bellekte
tutulur ve **önbelleğe asla yazılmaz** — önbellekteki içerik başkasına servis edilebileceği için.
Önbellekte yalnızca kamuya açık EPİAŞ üretim verisi vardır; anahtarında kullanıcıya ya da oturuma
dair hiçbir bilgi bulunmaz.

IP adresiniz yalnızca hız sınırı için geçici olarak işlenir (en fazla 60 saniyelik bir sayaç) ve
saklanmaz.

## Nasıl çalışıyor?

```
   Tarayıcınız                Cloudflare Worker              EPİAŞ
 ┌──────────────┐   HTTPS   ┌──────────────────┐  HTTPS  ┌──────────────┐
 │ elektrik-    │ ────────▶ │  aracı sunucu    │ ──────▶ │ Şeffaflık    │
 │ verileri.com │ ◀──────── │ (yalnızca iletir)│ ◀────── │ Platformu    │
 └──────────────┘           └──────────────────┘         └──────────────┘
   ▲ tüm hesaplama            ▲ hiçbir şey saklamaz        ▲ verinin kaynağı
     burada yapılır             (depolama yok)                (sizin hesabınız)
```

**Neden bir aracı sunucu var?** Tarayıcılar güvenlik kuralları (CORS) yüzünden EPİAŞ API'sine
doğrudan istek atamıyor. Bu yüzden araya, isteği yalnızca ileten çok küçük bir Cloudflare
Worker konuldu. Worker'ın kaynak kodunun tamamı bu depoda: [`worker.js`](worker.js) — 122
satır, bağımlılığı yok.

**Veriyi kim çekiyor?** Siz. Herkes kendi EPİAŞ Şeffaflık hesabıyla, kendi kotasıyla sorgu
yapar. Bizim bir "servis hesabımız" yok; bu yüzden hesabınızın bilgilerine ihtiyacımız da yok.

## Bir sorgu nasıl karşılanıyor?

1. Santrali ve tarih aralığını seçersiniz. Giriş yok, hesap yok.
2. Tarayıcınız bu veriyi aracı sunucudan HTTPS ile ister.
3. Aynı sorguyu başka bir ziyaretçi daha önce yaptıysa yanıt önbellekten gelir; EPİAŞ'a hiç
   gidilmez.
4. Gitmesi gerekiyorsa aracı sunucu Ember'ın hesabıyla çeker ve sonucu önbelleğe alır — son
   10 günü kapsayan aralıklar için 1 saat (EPİAŞ yakın tarihli veriyi revize edebiliyor), daha
   eski aralıklar için 30 gün, çünkü onlar değişmez.
5. Sayılar tarayıcınıza ulaşır. İstek hakkında hiçbir kayıt tutulmaz.

## Tarayıcınızda ne saklanıyor?

Yalnızca **sizin cihazınızda** kalan, kimseye gönderilmeyen dört şey var. Hiçbiri kişisel
bilgi (e-posta/şifre) içermez:

| Anahtar | İçerik | Amaç |
|---|---|---|
| `evLang` | `tr` veya `en` | Dil tercihiniz |
| `evTheme` | `light` veya `dark` | Tema tercihiniz |
| `evPlants` | Santral listesi (kamuya açık veri) | Her açılışta yeniden çekmemek için, günlük |
| `evCf:<santralId>:<yıl>` | Yıllık üretim toplamı (kamuya açık veri) | Kapasite faktörü tablosunu hızlandırmak için |

**Silmek isterseniz:** Tarayıcı ayarlarından bu site için "site verilerini sil" demeniz
yeterli. Ortak kullanılan bir bilgisayardaysanız gizli/özel pencerede kullanmanız önerilir.

**Çerez (cookie) kullanılmıyor.** Bu yüzden çerez onay penceresi de yok.

## Aracı sunucu (Cloudflare Worker) ne yapıyor, ne yapmıyor?

`worker.js` dosyasının tamamı bu depoda, satır satır okunabilir.

**Yapar:**
- `/login` → e-posta ve şifreyi EPİAŞ'a iletir, dönen oturum anahtarını tarayıcınıza verir.
- `/epias` → yalnızca **iki** EPİAŞ ucuna istek iletir: santral listesi ve gerçek zamanlı üretim.
  Başka hiçbir uca izin verilmez (beyaz liste).
- Yanıtlara `Cache-Control: no-store` başlığı ekler (ara sunucularda önbelleklenmesin diye).
- Yalnızca `elektrikverileri.com` / `.org` sayfalarından gelen isteklere yanıt verir.

**Yapmaz:**
- Veritabanı, dosya, KV, R2 veya başka **hiçbir depolama bağlantısı yoktur** — yazacak bir
  yeri yok.
- E-posta, şifre, oturum anahtarı veya sorgu içeriklerini **loglamaz**.
- Kullanıcı profili, çerez, oturum kaydı, analitik tutmaz.

**Dürüst not — geçici olarak işlenen tek şey:** Şifre deneme saldırılarını yavaşlatmak için,
`/login` isteklerinde **IP adresi + sayaç** worker'ın geçici belleğinde **en fazla 60 saniye**
tutulur (dakikada 8 denemeden fazlasını engellemek için). Diske yazılmaz, 60 saniye sonra
kendiliğinden düşer, başka hiçbir amaçla kullanılmaz.

## Doğrulayın — bize güvenmek zorunda değilsiniz

Bu iddiaları kendiniz denetleyebilirsiniz:

1. **Kaynak kodun tamamı burada.** Sitenin kendisi tek dosya ([`index.html`](index.html)),
   aracı sunucu 122 satır ([`worker.js`](worker.js)). Derleme adımı, paket bağımlılığı,
   gizli kod yok.
2. **Ağ trafiğini izleyin.** Tarayıcıda `F12` → **Network** sekmesi. Sayfanın yaptığı tüm
   istekler görünür: `licenses.json` (sitenin kendi dosyası), aracı sunucuya giden `/mode` ile
   `/epias`, ve 5. maddedeki üç dış dosya. **Tarayıcınızdan başka hiçbir yere bir şey gitmez.**
3. **Depolamayı görün.** `F12` → **Application** → **Local Storage**: yukarıdaki dört anahtar
   dışında bir şey bulamazsınız; e-posta/şifre orada yoktur.
4. **Tarayıcı zaten engelliyor.** Sayfada bir Content Security Policy (CSP) tanımlı:
   `connect-src` yalnızca kendi sunucumuza, aracı sunucuya ve Umami'nin adreslerine izin verir —
   Umami bu alan adında kapalı olduğu için pratikte veri yalnızca kendi sunucumuza ve aracıya
   gider. Bunların dışındaki her adres, kodda bir açık olsa bile **teknik olarak erişilemez**.
5. **Dışarıdan yüklenen dosyalar — ne görebilirler, ne göremezler.** Sayfadaki üç dosya bu
   sitede barındırılmıyor:
   - Ember Labs tasarımının kullandığı **Poppins** yazı tipi (`fonts.googleapis.com`,
     `fonts.gstatic.com`);
   - Ember Labs sayfasının bu aracı içine aldığı çerçeveyi boyutlandırmasını sağlayan jsDelivr
     üzerindeki **`@iframe-resizer/child`**;
   - `cloud.umami.is` adresindeki **Umami** analitik betiği.

   Bu sunucular, bir dosyayı barındıran her sunucunun gördüğünü görür: IP adresinizi,
   tarayıcınızın kimliğini ve dosyayı isteyen sayfanın adresini. Bunun dışında hiçbir şey
   gönderilmez.

   **Umami bu sitede hiçbir şey kaydetmiyor.** Etiketinde
   `data-domains="ember-labs-org.github.io"` yazıyor; dolayısıyla `elektrikverileri.com`
   üzerinde takip devre dışı. Tarayıcıda `track()` fonksiyonunu elle çağırıp ağı izleyerek
   doğruladık: **sıfır** istek çıktı. Analitik, bu aracın Ember Labs'te yayımlanan kopyası için
   var. Reklam ağı, Google Analytics, piksel ve hata izleme servisi yine yok; takip kodunun
   kendisi ([`analytics.js`](analytics.js)) yalnızca hangi düğmeye bastığınızı okur — ne
   yazdığınızı asla.
6. **Kendiniz barındırın.** İsterseniz bu depoyu kopyalayıp kendi alan adınızda ve kendi
   aracı sunucunuzla çalıştırabilirsiniz; kurulum adımları [`KURULUM.md`](KURULUM.md) dosyasında.
   Geliştirme için aracı sunucunun yerel bir taklidi de depoda
   ([`yerel-test-proxy.py`](yerel-test-proxy.py)).

## Barındırma sağlayıcıları hakkında şeffaflık

Sitenin bizim kontrolümüzde olmayan, altyapıdan kaynaklanan tek veri işleme noktası şudur:
Site **GitHub Pages** üzerinde barındırılıyor, aracı sunucu **Cloudflare Workers** üzerinde
çalışıyor. Her iki şirket de kendi altyapılarında standart bağlantı kayıtları (IP adresi,
tarih, istenen adres gibi) tutabilir. Bu kayıtlara bizim erişimimiz yoktur ve bunlar bu
projenin kodunun bir parçası değildir; ilgili şirketlerin kendi gizlilik politikalarına tabidir.

Aynı şekilde EPİAŞ, kendi hesabınızla yaptığınız sorguları kendi sistemlerinde kaydedebilir —
tıpkı EPİAŞ'ın sitesine doğrudan girdiğinizdeki gibi.

## Güvenlik önlemleri

- **Uçtan uca HTTPS** — hem sitede hem aracı sunucuda zorunlu. Site sertifikası Let's Encrypt
  (GitHub Pages tarafından otomatik yenilenir), aracı sunucununki Cloudflare tarafından yönetilir.
- **Content Security Policy** — sayfa yalnızca kendi kaynağı ve aracı sunucu ile konuşabilir.
- **Uç beyaz listesi** — aracı sunucu yalnızca iki EPİAŞ ucuna istek iletir.
- **Origin beyaz listesi** — aracı sunucu yalnızca bu projenin sayfalarına yanıt verir.
- **Hız sınırı** — ziyaretçi başına dakikada 120 veri isteği; önbellek sayesinde tekrar eden sorgular EPİAŞ'a hiç gitmez.
- **Depolama yok** — saklanmayan veri, sızdırılamaz.

Bir güvenlik açığı fark ederseniz lütfen depoda bir **issue** açın (açığın ayrıntısını
paylaşmadan önce iletişime geçmeniz yeterlidir).

## Veri kaynağı ve sorumluluk reddi

**VERİ: EPİAŞ ŞEFFAFLIK PLATFORMU** | Burada sunulan tüm görsel, grafik ve veriler
bilgilendirme amaçlı olup söz konusu verilerden kaynaklanabilecek kayıp ve zararlardan dolayı
Enerji Piyasaları İşletme A.Ş. veya https://elektrikverileri.com hukuken sorumluluk kabul
etmez. Sunulan tüm içerik ve veriler kaynak gösterilmek suretiyle çoğaltılabilir ve
kullanılabilir.

Kapasite bilgileri EPDK lisans listesinden alınmıştır. Bu site **resmî bir EPİAŞ/EPDK sitesi
değildir**. Gösterilen üretim verisi "gerçek zamanlı üretim" verisidir; uzlaştırmaya esas
değildir.

## Depodaki dosyalar

| Dosya | Açıklama |
|---|---|
| `index.html` | Sitenin tamamı (tek dosya, bağımlılıksız) |
| `worker.js` | Cloudflare Worker — aracı sunucu kaynak kodu |
| `licenses.json` | EPDK lisans listesinden üretilen kapasite tablosu |
| `KURULUM.md` | Sıfırdan kurulum rehberi (Cloudflare + GitHub Pages + DNS) |
| `yerel-test-proxy.py` | Yerel geliştirme için aracı sunucunun Python taklidi |
| `CNAME` | GitHub Pages alan adı ayarı |
