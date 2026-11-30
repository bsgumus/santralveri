# elektrikverileri.com — Yayına Alma Rehberi

Mimari (tamamı ücretsiz katmanlarda):

```
Ziyaretçi ──HTTPS──▶ GitHub Pages (index.html + licenses.json, statik)
                │
                └──HTTPS──▶ Cloudflare Worker (/login, /epias) ──▶ EPİAŞ
```

Ziyaretçi kendi EPİAŞ hesabıyla giriş yapar; Worker yalnızca aracıdır,
hiçbir bilgiyi saklamaz/loglamaz.

---

## 1) Cloudflare Worker (API) — ~10 dk

1. https://dash.cloudflare.com adresinde ücretsiz hesap açın / girin.
2. Sol menü **Workers & Pages → Create → Create Worker**.
3. İsim: `elektrikverileri-api` → **Deploy**.
4. **Edit code** deyin, açılan editördeki her şeyi silin,
   bu klasördeki `worker.js` içeriğini yapıştırın → **Deploy**.
5. Size verilen adresi not edin, şuna benzer:
   `https://elektrikverileri-api.KULLANICIADI.workers.dev`

Test: terminalde
```bash
curl -X POST https://elektrikverileri-api.KULLANICIADI.workers.dev/login -H "Content-Type: application/json" -d '{"username":"x","password":"y"}'
```
`{"error":"Giriş başarısız..."}` dönüyorsa worker çalışıyor demektir.

## 2) index.html'e worker adresini yazın

`index.html` içinde şu satırı bulun (en üstte, AYAR bölümünde):
```js
const WORKER_URL = "https://elektrikverileri-api.DEGISTIR.workers.dev";
```
`DEGISTIR` kısmını kendi worker adresinizle değiştirin.

## 3) GitHub Pages — ~10 dk

1. https://github.com adresinde hesap açın / girin.
2. Sağ üst **+ → New repository**. Ad: `elektrikverileri`,
   görünürlük **Public** → **Create repository**.
3. **uploading an existing file** bağlantısına tıklayın; şu 4 dosyayı sürükleyin:
   `index.html`, `licenses.json`, `CNAME`, `worker.js` (worker.js zorunlu değil, yedek olarak dursun)
   → **Commit changes**.
4. Repo'da **Settings → Pages**: Source = **Deploy from a branch**,
   Branch = **main / (root)** → **Save**.
5. Birkaç dakika sonra `https://KULLANICIADI.github.io/elektrikverileri/` açılır.
   (CNAME dosyası yüzünden otomatik olarak elektrikverileri.com'a yönlenmeye çalışır;
   DNS tamamlanana kadar 404 görebilirsiniz — normal.)

## 4) Porkbun DNS — ~5 dk (elektrikverileri.com)

Porkbun → Domain Management → elektrikverileri.com → **DNS Records**.
Varsa mevcut A/ALIAS/CNAME kayıtlarını (parking) silin, şunları ekleyin:

| Tip   | Host | Cevap                    |
|-------|------|--------------------------|
| A     | (boş)| 185.199.108.153          |
| A     | (boş)| 185.199.109.153          |
| A     | (boş)| 185.199.110.153          |
| A     | (boş)| 185.199.111.153          |
| CNAME | www  | KULLANICIADI.github.io   |

Sonra GitHub repo → **Settings → Pages → Custom domain** kutusuna
`elektrikverileri.com` yazın → Save → **Enforce HTTPS** kutusunu işaretleyin
(sertifika hazır olunca aktifleşir, ~15 dk - birkaç saat).

## 5) elektrikverileri.org → .com yönlendirmesi

Porkbun → elektrikverileri.org → **URL Forwarding**:
`https://elektrikverileri.com` adresine **301 (permanent)** yönlendirme ekleyin
(subdomain forwarding / wildcard işaretli).

## 6) Son kontrol

- https://elektrikverileri.com → giriş ekranı gelmeli.
- EPİAŞ hesabınızla girin → santral arayın → veri çekin.
- https://elektrikverileri.org → .com'a yönlenmeli.

---

## Yerel test (yayına almadan)

```bash
cd webyayin
python3 yerel-test-proxy.py          # worker taklidi (port 8799)
python3 -m http.server 8798          # ayrı terminalde, site (port 8798)
```
Tarayıcı: http://localhost:8798/?api=http://localhost:8799

**Önce iki geçici satır gerekir.** Üretimde yerel adresler bilerek kapalıdır, bu yüzden
yerel kopyada şunları geçici olarak geri eklemelisiniz (commit ETMEYİN):

1. `index.html` → CSP `connect-src` sonuna: `http://localhost:8799 http://127.0.0.1:8799`
2. `worker.js` → `ORIGINS` listesine: `/^http:\/\/localhost(:\d+)?$/,`
   (yalnızca worker'ı da yerelde çalıştıracaksanız; `yerel-test-proxy.py` kullanıyorsanız gerekmez)

`?api=` parametresi zaten yalnızca sayfanın kendisi localhost'tan servis edildiğinde
geçerlidir; canlı alan adında yok sayılır.

## Aracı sunucuyu özel bir alan adına taşımak (api.elektrikverileri.com)

> **TAMAMLANDI — 30 Kas 2026.** `api.elektrikverileri.com` yayında. Aşağıdaki yordam
> kayıt amaçlı duruyor; yeni bir kurulum yapacaklar için geçerli.
>
> **Yaşanan tuzak:** Workers → Domains → **Add Domain** penceresi, zone Cloudflare'de
> *Active* olmasına ve worker ile **aynı hesapta** bulunmasına rağmen ısrarla
> "No zones match api.elektrikverileri.com" dedi (yeni sekme ve yeniden giriş de
> çözmedi). Penceredeki **"Onboard domain"** düğmesine BASMAYIN: o, alt alan adını
> bağımsız bir zone olarak eklemeye çalışır ve ayrı NS delegasyonu ister.
> Çözüm, Custom Domain'in otomatik yaptığı iki şeyi elle yapmaktır:
>
> 1. **DNS → Add record:** `AAAA` / adı `api` / değeri `100::` / **Proxied (turuncu)**.
>    `100::` IPv6 kara deliğidir; trafik oraya gitmez, kayıt yalnızca Cloudflare'in
>    isteği karşılaması için vardır. Gri bulutta worker devreye GİRMEZ.
> 2. **Zone → Workers Routes → Add route:** `api.elektrikverileri.com/*` → worker
>    `elektrikverileri-api` (environment: production).
>
> Sertifikayı Universal SSL karşılar (kök + birinci seviye alt alan adları).
> Doğrulandı: sertifika Let's Encrypt 30 Kas 2026 → 28 Şub 2027, `/mode` shared,
> izinsiz origin yansıtılmıyor, `/login` 403, beyaz liste dışı uç 403, gerçek veri
> 1.608 kayıt, önbellek MISS 1,63 sn → HIT 0,80 sn.

Kazanım: **zone seviyesinde hız sınırı** (worker içi sayaç dağıtık yükü durduramaz),
kurumsal ve kalıcı bir adres (`workers.dev` alt adı kişisel hesaba bağlıdır) ve zone
ayarlarına erişim (Cache Rules, WAF, analytics).

Önbellek bir kazanım DEĞİL: kenar önbelleği `workers.dev` üzerinde de çalışıyor —
30 Kas 2026'da üç kez ölçüldü (MISS 1,78 sn → HIT 0,70 sn, aynı 468 KB gövde).
Cloudflare belgeleri `cache.put` ile **tiered caching'in uyumsuz** olduğunu da
söylüyor; yani özel alan adı önbelleği hızlandırmaz. Bu taşıma bir arıza düzeltmesi
değil, sağlamlaştırmadır.

**Ön koşul:** Workers "Custom Domain" için alan adının DNS'i Cloudflare'de olmalı.
elektrikverileri.com şu anda Porkbun'da, dolayısıyla ad sunucuları değişecek.

### Taşıma öncesi mevcut kayıtlar (30 Kas 2026 itibarıyla)

| Tip | Ad | Değer |
|---|---|---|
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| CNAME | www | bsgumus.github.io |
| TXT | _acme-challenge | `bywVLWN1VpEYUlPYJShB4xahg6mSgSL7Nrz9FMq5t0U` |
| TXT | _acme-challenge | `bCtTXCF0od8lna16qt37rlXnERpkXUZcs4_1jSktDLI` |

MX, CAA ve AAAA kaydı **yok**; `api` alt alan adı boş (çakışma yok).
İki `_acme-challenge` TXT kaydı Porkbun'ın kendi Let's Encrypt doğrulamasından kalma;
siteyi GitHub Pages servis ettiği için işlevsel değiller ama **silmeyin**, taşımada
aynen aktarılsınlar (bedeli yok, yanlış tahminin bedeli var).

Sitenin canlı sertifikası GitHub'ın: Let's Encrypt, CN=elektrikverileri.com,
5 Eki 2026 → 3 Oca 2027. GitHub bunu HTTP-01 ile yeniler, yani alan adının
80/443'te GitHub'ın IP'lerine çözülmesi gerekir — proxy'yi açmamanın asıl sebebi bu.

### Adımlar

1. **Cloudflare'de zone oluştur:** dash.cloudflare.com → *Add a site* → `elektrikverileri.com`
   → **Free** plan. Cloudflare mevcut kayıtları tarayıp içeri aktarır.
2. **İçeri aktarılanları yukarıdaki tabloyla KARŞILAŞTIR.** Eksik varsa elle ekle.
   Bu adım atlanırsa ad sunucusu değişince site kapanır.
3. **Pages kayıtlarını "DNS only" yap (gri bulut).** Cloudflare içeri aktarırken dört A
   kaydını ve www CNAME'i varsayılan olarak **Proxied** (turuncu) yapar; beşini de gri buluta
   çekin. Proxy açık kalırsa GitHub'ın HTTP-01 sertifika yenilemesi bozulabilir ("Always Use
   HTTPS" ACME isteğini yönlendirir) ve SSL modu Flexible'da kalırsa yönlendirme döngüsü
   oluşur. Gri bulutta site bugünküyle **bire bir aynı** davranır. İleride proxy açmak
   isterseniz önce SSL/TLS modunu **Full (strict)** yapın.
   TXT kayıtları zaten proxy'lenemez; onlara dokunmayın.
   Cloudflare'in "MX kaydı ekleyin" uyarısını **yok sayın** — bu alan adında e-posta yok.
4. **Porkbun → elektrikverileri.com → Authoritative Nameservers** → Cloudflare'in verdiği iki
   ad sunucusunu yaz. Yayılma genelde dakikalar sürer; kayıtlar aynı olduğu için kesinti olmaz.
5. **elektrikverileri.org'a DOKUNMA.** .org → .com yönlendirmesi Porkbun'ın URL Forwarding
   özelliğidir; .org'un ad sunucuları Porkbun'da kalmalı, yoksa yönlendirme kaybolur.
6. Zone aktif olunca: Cloudflare → worker (`elektrikverileri-api`) → **Settings → Domains &
   Routes → Add → Custom Domain** → `api.elektrikverileri.com`. DNS kaydı otomatik oluşur,
   sertifika birkaç dakikada hazırlanır.
7. Doğrula: `curl https://api.elektrikverileri.com/mode` → `{"mode":"shared"}`
8. **Ancak bundan sonra** `index.html` içinde `const WORKER_URL` ve CSP
   `connect-src` değerlerini yeni adrese çevir. İkisi BİRLİKTE değişmeli.
9. İsteğe bağlı: zone hazırken **Security → WAF → Rate limiting rules** ile `/login` ve
   `/epias` için gerçek bir hız sınırı tanımla (ücretsiz planda 1 kural hakkı var).
10. Eski `*.workers.dev` adresi çalışmaya devam eder; worker ayarlarından kapatılabilir.

## Güncelleme nasıl yapılır?

- **Site**: GitHub repo'da dosyaya tıklayın → kalem (Edit) → değiştirin → Commit.
  1-2 dk içinde yayına yansır.
- **Worker**: Cloudflare dashboard → worker → Edit code → yapıştır → Deploy.
- **Lisans listesi** (yeni kapasiteler için): EPDK'dan yeni Lisanslar.xls indirin,
  yerel SantralDashboard klasörüne koyun; licenses.json'u yeniden ürettirin ve
  GitHub'daki licenses.json'u güncelleyin.

## Girişsiz (paylaşımlı hesap) moda geçiş

Relay iki modda çalışır ve modu **secret'ların varlığından** kendisi seçer:

| Secret durumu | Mod | Davranış |
|---|---|---|
| Tanımlı değil | `user` | Ziyaretçi kendi EPİAŞ hesabıyla giriş yapar (varsayılan) |
| `EPIAS_USERNAME` + `EPIAS_PASSWORD` tanımlı | `shared` | Relay kurumsal hesapla kendisi giriş yapar; sayfa giriş ekranı göstermez |

**Secret nasıl tanımlanır?**

Panelden: Cloudflare → Workers & Pages → ilgili worker → **Settings → Variables and
Secrets** → *Add* → tür **Secret (encrypt)** → adı `EPIAS_USERNAME`, sonra aynı şekilde
`EPIAS_PASSWORD` → **Deploy**.

Komut satırından:

```bash
npx wrangler secret put EPIAS_USERNAME
npx wrangler secret put EPIAS_PASSWORD
```

Doğrulama: `curl https://<worker-adresi>/mode` → `{"mode":"shared"}` dönmelidir.
Geri alma: secret'ları silmek yeterlidir; relay anında `user` moduna döner.

**Kurallar:**
- Kimlik bilgileri **asla** koda, `wrangler.toml`'a veya depoya yazılmaz — yalnızca
  secret deposuna. Depo herkese açıktır ve git geçmişi kalıcıdır.
- Şifre e-posta/sohbet üzerinden paylaşılmışsa kurulumdan sonra **değiştirilmelidir**.
- `shared` moda geçildiğinde README'nin gizlilik bölümü de aynı değişiklikte
  güncellenmelidir; aksi halde yayında duran beyan yanlış olur.
- Kurumsal hesap kullanılırken tüm sorgular tek hesaba yazılır: EPİAŞ'ın kullanım
  koşulları (tek hesapla kamuya hizmet) önceden yazılı olarak teyit edilmelidir.

## Notlar / sınırlar

- Cloudflare Workers ücretsiz katman: 100.000 istek/gün — fazlasıyla yeterli.
- GitHub Pages: statik dosya, sınırsız görüntüleme (100 GB/ay bant genişliği).
- Ziyaretçi şifresi: tarayıcı → worker → EPİAŞ yolunda yalnızca HTTPS ile taşınır;
  worker'da saklanmaz. Oturum anahtarı (TGT) sekme belleğinde ~50 dk tutulur.
- Site, EPİAŞ hesabı olmayanlar için ÇALIŞMAZ (bilinçli tasarım — herkes kendi
  hesabıyla, kendi kotasıyla veri çeker).
