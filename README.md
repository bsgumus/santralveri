# elektrikverileri.com — Power Plant Generation Dashboard

Plant-level hourly electricity generation from the **EPİAŞ Transparency Platform**: search,
charts, capacity factors and Excel/CSV downloads. A single-page, open-source tool.

🔗 **[elektrikverileri.com](https://elektrikverileri.com)** · English / Turkish interface

> 🇹🇷 **Bu belgenin Türkçesi için: [aşağıya bakın](#turkce).**

---

## Owner

| Role | Person |
| :-- | :-- |
| Owner | Bahadır Gümüş |
| Backup | Carla Brown |
| Team | Europe |

## 🔒 Privacy: you don't sign in, and nothing about you is stored

**In short:** you don't need an account and you don't enter any credentials. The site asks a
small relay server for the data, the relay fetches it from the EPİAŞ Transparency Platform using
a single account held by Ember, and the numbers come back to your browser. No cookies, and
nothing about you is stored anywhere. Both versions of the page load a few scripts and fonts
from other sites, listed under "Don't take our word for it" below. One of them is Umami, a
cookieless analytics service that collects no personal data: it counts visits on the Ember Labs
version and is switched off on elektrikverileri.com.

| Data | Where it lives | For how long |
|---|---|---|
| Anything identifying you | **Nowhere** — you never sign in | — |
| Language/theme preference | Your own browser (localStorage) | Until you clear it |
| Plant list & generation summaries | Your own browser (local cache) | Until you clear it |
| Public generation data | Shared cache on the relay | 1 hour (recent) / 30 days (past) |
| Ember's EPİAŞ credentials | Cloudflare's encrypted secret store | Never in the code or this repo |
| Anonymous usage counts (pages, clicks, country, device type) — Ember Labs version only | Umami, cookieless | Umami's own retention policy |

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
     happens here               (no storage at all)          (Ember's account)
```

**Why is there a relay at all?** Browsers cannot call the EPİAŞ API directly because of
cross-origin (CORS) restrictions. So a very small Cloudflare Worker sits in between and does
nothing but forward the request. Its complete source is in this repository:
[`worker.js`](worker.js) — 240 lines, no dependencies.

**Whose account is used?** Ember's. The relay signs in to EPİAŞ with a single account held by
Ember, kept as an encrypted Cloudflare secret. You never need an EPİAŞ account of your own, and
we never ask for your credentials.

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
| `evPlants` | Power plant list (public data) | Avoids re-fetching on every visit; refreshed daily |
| `evCf:<plantId>:<year>` | Annual generation totals (public data) | Speeds up the capacity factor table |

**To clear them:** use "delete site data" for this site in your browser settings. On a shared
computer, we recommend using a private/incognito window.

**No cookies are used** — which is also why there is no cookie consent banner.

---

## What the relay server does and does not do

The entire source of `worker.js` is in this repository and can be read line by line.

**It does:**
- `/mode` → tells the page that the relay uses Ember's account, so no sign-in screen is shown.
- `/login` → a fallback that is not used while Ember's account is set. If Ember's account were
  ever removed from the relay, the page would ask visitors to sign in with their own EPİAŞ
  account, and this endpoint would forward their email and password to EPİAŞ.
- `/epias` → forwards requests to exactly **two** EPİAŞ endpoints (plant list, real-time
  generation). Everything else is refused (allowlist).
- Sets `Cache-Control: no-store` on sign-in and error responses. Generation data carries
  `Cache-Control: public, max-age=…` instead, because those responses are the public figures
  that the shared cache is there to hold.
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
   relay is 240 lines ([`worker.js`](worker.js)). No build step, no dependencies, nothing hidden.
2. **Watch the network traffic.** Press `F12` → **Network**. You will see every request the page
   makes: `licenses.json` (served from this site itself), `/mode` and `/epias` on the relay, and
   the third-party requests listed in point 5. **No request goes anywhere else.**
3. **Inspect the storage.** `F12` → **Application** → **Local Storage**: you will find only the
   three keys listed above — no email, no password.
4. **The browser already enforces it.** The page ships a Content Security Policy whose
   `connect-src` permits only our own origin, the relay and Umami. Even if the code had a flaw,
   data **technically could not be sent** to any other address.
5. **Third-party code, listed.** Both versions of the page load three things from other sites:
   Umami's script (`cloud.umami.is`, cookieless usage counts with no personal data), the
   iframe-resizer script from jsDelivr (`cdn.jsdelivr.net`, so the tool fits the Ember Labs page)
   and the Poppins font from Google Fonts. Those servers see what any server hosting a file sees:
   your IP address, your browser's user agent and the address of the page that asked for the file.

   **Umami counts nothing on elektrikverileri.com.** Its tag carries
   `data-domains="ember-labs-org.github.io"`, so the tracker is inactive on every other domain —
   checked by calling its `track()` function in the browser and watching the network: zero
   requests left the page. No ad network, no Google Analytics, no pixels, no error-reporting
   service.
6. **Self-host it.** You are free to clone this repository and run it on your own domain with
   your own relay; setup steps are in [`KURULUM.md`](KURULUM.md) (in Turkish). A local stand-in
   for the relay is included for development ([`yerel-test-proxy.py`](yerel-test-proxy.py)).

---

## Transparency about infrastructure providers

There is one data-processing point outside our control: the site is hosted on **GitHub Pages**
and the relay runs on **Cloudflare Workers**. Both companies may keep standard connection logs
(IP address, timestamp, requested URL) as part of their infrastructure. We have no access to
those logs, they are not part of this project's code, and they are governed by those companies'
own privacy policies. The same applies to Umami, jsDelivr and Google Fonts, which see your IP
address when your browser loads their files.

Likewise, EPİAŞ may record the queries the relay makes with Ember's account in their systems.

---

## Security measures

- **HTTPS end to end** — enforced on both the site and the relay. The site's certificate comes
  from Let's Encrypt (renewed automatically by GitHub Pages); the relay's is managed by Cloudflare.
- **Content Security Policy** — the page may only talk to its own origin, the relay and Umami.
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
source is cited. EPİAŞ has given Ember permission to show this data in a public,
non-commercial tool.

Capacity figures come from the EPDK licence list. This is **not an official EPİAŞ/EPDK website**.
The generation figures shown are "real-time generation" data and are not the basis for settlement.

### Rights

Both sources are published by public bodies for public use, and both are cited in the tool.

- **EPİAŞ** states in the notice above that its content and data may be reproduced and used
  provided the source is cited. The tool cites EPİAŞ on every screen and in every export.
  Generation figures are fetched live for the plants and dates the visitor picks; they are not
  redistributed here as a dataset.
- **EPDK** publishes the electricity market licence register as a
  [public query service](https://lisans.epdk.gov.tr/epvys-web/faces/pages/lisans/elektrikUretim/elektrikUretimOzetSorgula.xhtml)
  — no account, no sign-in, an Excel export open to anyone. `licenses.json` is derived from that
  export, filtered to licences in force, and keeps only facility name and capacity. EPDK is cited
  wherever a capacity factor appears.

The [methodology page](methodology.html) carries the same statement for visitors.

---

## Files in this repository

| File | Description |
|---|---|
| `index.html` | The entire site (single file, no dependencies) |
| `methodology.html` | How capacity factors are calculated and how the capacity table is built |
| `analytics.js` | Ember Labs usage tracking (Umami events, no personal data) |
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
aracı sunucudan istiyor; aracı sunucu EPİAŞ Şeffaflık Platformu'ndan Ember'e ait tek bir hesapla
çekip tarayıcınıza dönüyor. Çerez yok ve hakkınızda hiçbir şey hiçbir yerde saklanmıyor.
Sayfanın her iki sürümü de başka sitelerden birkaç betik ve font yüklüyor; hepsi aşağıdaki
"Doğrulayın" bölümünde tek tek sayılıyor. Bunlardan biri, çerez kullanmayan ve kişisel veri
toplamayan Umami analitiği: Ember Labs sürümünde ziyaretleri sayıyor, elektrikverileri.com'da
ise kapalı.

| Veri | Nerede | Ne kadar süreyle |
|---|---|---|
| Sizi tanımlayan herhangi bir bilgi | **Hiçbir yerde** — giriş yapmıyorsunuz | — |
| Dil/tema tercihiniz | Kendi tarayıcınız (localStorage) | Siz silene kadar |
| Santral listesi & üretim özetleri | Kendi tarayıcınız (önbellek) | Siz silene kadar |
| Kamuya açık üretim verisi | Aracı sunucudaki ortak önbellek | 1 saat (yakın) / 30 gün (geçmiş) |
| Ember'in EPİAŞ kimlik bilgileri | Cloudflare şifreli secret deposu | Kodda ve bu depoda asla |
| Anonim kullanım sayıları (sayfa, tıklama, ülke, cihaz türü) — yalnız Ember Labs sürümünde | Umami, çerezsiz | Umami'nin kendi saklama politikası |

Aracı sunucu EPİAŞ'a Ember'in kendi hesabıyla giriş yapar. Bu oturum anahtarı yalnızca bellekte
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
     burada yapılır             (depolama yok)                (Ember'in hesabı)
```

**Neden bir aracı sunucu var?** Tarayıcılar güvenlik kuralları (CORS) yüzünden EPİAŞ API'sine
doğrudan istek atamıyor. Bu yüzden araya, isteği yalnızca ileten çok küçük bir Cloudflare
Worker konuldu. Worker'ın kaynak kodunun tamamı bu depoda: [`worker.js`](worker.js) — 240
satır, bağımlılığı yok.

**Hangi hesap kullanılıyor?** Ember'in. Aracı sunucu EPİAŞ'a Ember'e ait tek bir hesapla giriş
yapar; bu hesabın bilgileri şifreli bir Cloudflare secret'ı olarak tutulur. Kendi EPİAŞ
hesabınıza ihtiyacınız yok ve sizden hiçbir kimlik bilgisi istemiyoruz.

## Bir sorgu nasıl karşılanıyor?

1. Santrali ve tarih aralığını seçersiniz. Giriş yok, hesap yok.
2. Tarayıcınız bu veriyi aracı sunucudan HTTPS ile ister.
3. Aynı sorguyu başka bir ziyaretçi daha önce yaptıysa yanıt önbellekten gelir; EPİAŞ'a hiç
   gidilmez.
4. Gitmesi gerekiyorsa aracı sunucu Ember'in hesabıyla çeker ve sonucu önbelleğe alır — son
   10 günü kapsayan aralıklar için 1 saat (EPİAŞ yakın tarihli veriyi revize edebiliyor), daha
   eski aralıklar için 30 gün, çünkü onlar değişmez.
5. Sayılar tarayıcınıza ulaşır. İstek hakkında hiçbir kayıt tutulmaz.

## Tarayıcınızda ne saklanıyor?

Yalnızca **sizin cihazınızda** kalan, kimseye gönderilmeyen dört şey var. Hiçbiri kişisel
bilgi (e-posta/şifre) içermez:

| Anahtar | İçerik | Amaç |
|---|---|---|
| `evLang` | `tr` veya `en` | Dil tercihiniz |
| `evPlants` | Santral listesi (kamuya açık veri) | Her açılışta yeniden çekmemek için, günlük |
| `evCf:<santralId>:<yıl>` | Yıllık üretim toplamı (kamuya açık veri) | Kapasite faktörü tablosunu hızlandırmak için |

**Silmek isterseniz:** Tarayıcı ayarlarından bu site için "site verilerini sil" demeniz
yeterli. Ortak kullanılan bir bilgisayardaysanız gizli/özel pencerede kullanmanız önerilir.

**Çerez (cookie) kullanılmıyor.** Bu yüzden çerez onay penceresi de yok.

## Aracı sunucu (Cloudflare Worker) ne yapıyor, ne yapmıyor?

`worker.js` dosyasının tamamı bu depoda, satır satır okunabilir.

**Yapar:**
- `/mode` → sayfaya aracı sunucunun Ember'in hesabını kullandığını bildirir; bu yüzden giriş
  ekranı gösterilmez.
- `/login` → Ember'in hesabı tanımlıyken kullanılmayan bir yedek. Ember'in hesabı aracı
  sunucudan kaldırılırsa sayfa ziyaretçilerden kendi EPİAŞ hesaplarıyla giriş yapmalarını
  ister ve bu uç e-posta ve şifrelerini EPİAŞ'a iletir.
- `/epias` → yalnızca **iki** EPİAŞ ucuna istek iletir: santral listesi ve gerçek zamanlı üretim.
  Başka hiçbir uca izin verilmez (beyaz liste).
- Giriş ve hata yanıtlarına `Cache-Control: no-store` başlığı ekler. Üretim verisi yanıtları ise
  `Cache-Control: public, max-age=…` taşır; çünkü ortak önbelleğin tuttuğu şey tam olarak bu
  kamuya açık rakamlardır.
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
   aracı sunucu 240 satır ([`worker.js`](worker.js)). Derleme adımı, paket bağımlılığı,
   gizli kod yok.
2. **Ağ trafiğini izleyin.** Tarayıcıda `F12` → **Network** sekmesi. Sayfanın yaptığı tüm
   istekler görünür: `licenses.json` (sitenin kendi dosyası), aracı sunucuya giden `/mode` ile
   `/epias` ve 5. maddede listelenen üçüncü taraf istekleri. **Başka hiçbir adrese istek gitmez.**
3. **Depolamayı görün.** `F12` → **Application** → **Local Storage**: yukarıdaki üç anahtar
   dışında bir şey bulamazsınız; e-posta/şifre orada yoktur.
4. **Tarayıcı zaten engelliyor.** Sayfada bir Content Security Policy (CSP) tanımlı:
   `connect-src` yalnızca kendi sunucumuza, aracı sunucuya ve Umami'ye izin verir. Yani kodda bir açık
   olsa bile, veriler **başka bir adrese teknik olarak gönderilemez**.
5. **Dışarıdan yüklenen kodlar — tek tek.** Sayfanın her iki sürümü de başka sitelerden üç şey
   yükler: Umami betiği (`cloud.umami.is`; çerezsiz, kişisel veri içermeyen kullanım sayıları),
   jsDelivr'den iframe-resizer betiği (`cdn.jsdelivr.net`; aracın Ember Labs sayfasına sığması
   için) ve Google Fonts'tan Poppins fontu. Bu sunucular, bir dosyayı barındıran her sunucunun
   gördüğünü görür: IP adresinizi, tarayıcınızın kimliğini ve dosyayı isteyen sayfanın adresini.

   **Umami elektrikverileri.com'da hiçbir şey saymıyor.** Etiketinde
   `data-domains="ember-labs-org.github.io"` yazdığı için takip diğer tüm alan adlarında devre
   dışı; tarayıcıda `track()` fonksiyonu elle çağrılıp ağ izlenerek doğrulandı: sıfır istek
   çıktı. Reklam ağı, Google Analytics, piksel veya hata izleme servisi yoktur.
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
Aynısı, tarayıcınız dosyalarını yüklerken IP adresinizi gören Umami, jsDelivr ve Google Fonts
için de geçerlidir.

Aynı şekilde EPİAŞ, aracı sunucunun Ember'in hesabıyla yaptığı sorguları kendi sistemlerinde
kaydedebilir.

## Güvenlik önlemleri

- **Uçtan uca HTTPS** — hem sitede hem aracı sunucuda zorunlu. Site sertifikası Let's Encrypt
  (GitHub Pages tarafından otomatik yenilenir), aracı sunucununki Cloudflare tarafından yönetilir.
- **Content Security Policy** — sayfa yalnızca kendi kaynağı, aracı sunucu ve Umami ile konuşabilir.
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
kullanılabilir. EPİAŞ, Ember'e bu verileri kamuya açık ve ticari olmayan bir araçta gösterme
izni vermiştir.

Kapasite bilgileri EPDK lisans listesinden alınmıştır. Bu site **resmî bir EPİAŞ/EPDK sitesi
değildir**. Gösterilen üretim verisi "gerçek zamanlı üretim" verisidir; uzlaştırmaya esas
değildir.

### Kullanım hakları

Her iki kaynak da kamu kurumları tarafından kamunun kullanımına açık biçimde yayımlanıyor ve
ikisi de araçta kaynak gösteriliyor.

- **EPİAŞ**, yukarıdaki bildiriminde içerik ve verilerin kaynak gösterilmek suretiyle
  çoğaltılabileceğini ve kullanılabileceğini belirtiyor. Araç, EPİAŞ'ı her ekranda ve her dışa
  aktarmada kaynak gösteriyor. Üretim rakamları ziyaretçinin seçtiği santral ve tarihler için
  canlı çekiliyor; burada veri kümesi olarak yeniden dağıtılmıyor.
- **EPDK**, elektrik piyasası lisans kaydını
  [kamuya açık bir sorgu hizmeti](https://lisans.epdk.gov.tr/epvys-web/faces/pages/lisans/elektrikUretim/elektrikUretimOzetSorgula.xhtml)
  olarak yayımlıyor: hesap yok, giriş yok, Excel çıktısı herkese açık. `licenses.json` bu
  çıktıdan türetildi, yürürlükteki lisanslara göre süzüldü ve yalnızca tesis adı ile kapasiteyi
  tutuyor. Kapasite faktörünün geçtiği her yerde EPDK kaynak gösteriliyor.

Aynı açıklama ziyaretçiler için [yöntem sayfasında](methodology.html) da yer alıyor.

## Depodaki dosyalar

| Dosya | Açıklama |
|---|---|
| `index.html` | Sitenin tamamı (tek dosya, bağımlılıksız) |
| `methodology.html` | Kapasite faktörünün nasıl hesaplandığı ve kapasite tablosunun nasıl kurulduğu |
| `analytics.js` | Ember Labs kullanım takibi (Umami olayları, kişisel veri yok) |
| `worker.js` | Cloudflare Worker — aracı sunucu kaynak kodu |
| `licenses.json` | EPDK lisans listesinden üretilen kapasite tablosu |
| `KURULUM.md` | Sıfırdan kurulum rehberi (Cloudflare + GitHub Pages + DNS) |
| `yerel-test-proxy.py` | Yerel geliştirme için aracı sunucunun Python taklidi |
| `CNAME` | GitHub Pages alan adı ayarı |

## Disclosure of AI use

This statement also appears in the tool's [methodology page](methodology.html).

**Disclosure of AI use**  
The site and the relay were written with AI assistance. The data sources, the method and the
published figures were chosen and checked by the author.  
As per Ember's AI use policy, responsibility for the quality and accuracy of the output lies with the author.

**Yapay zekâ kullanımının açıklanması**  
Site ve aracı sunucu yapay zekâ desteğiyle yazıldı. Veri kaynakları, yöntem ve yayımlanan
rakamlar yazar tarafından seçildi ve denetlendi.  
Ember'in yapay zekâ kullanım politikası uyarınca çıktının kalitesi ve doğruluğu konusundaki sorumluluk yazara aittir.
