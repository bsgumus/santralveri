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

## Aracı sunucuyu özel bir alan adına taşımak (isteğe bağlı)

`*.workers.dev` yerine `api.ornek.com` gibi bir adres iki şey kazandırır:

- **Zone seviyesinde hız sınırı** — worker içindeki sayaç isolate başına çalıştığı için
  dağıtık yükü durduramaz; gerçek sınır ancak zone kuralıyla konur (ücretsiz planda 1 kural).
- **Önbellek davranışının garantisi.** (Not: ölçtüğümüz kadarıyla kenar önbelleği
  `workers.dev` üzerinde de çalışıyor — aynı sorgunun ikinci isteği `X-Cache: HIT`
  dönüyor ve süresi yarıya iniyor. Yani bu bir düzeltme değil, sağlamlaştırmadır.)

**Ön koşul:** alan adının DNS'i Cloudflare'de olmalı. elektrikverileri.com şu anda
Porkbun'da; Workers "Custom Domain" özelliği için ad sunucularını Cloudflare'e taşımak
gerekir (GitHub Pages kayıtları da oraya taşınır). Alternatif: Ember'ın kendi Cloudflare
hesabındaki bir alan adı (ör. `api-tr.ember-energy.org`) — kurumsal kimliğin kurumsal
hesapta durması açısından da daha doğru olur.

Adımlar:

1. Cloudflare → worker → **Settings → Domains & Routes → Add → Custom Domain** →
   `api.ornek.com` (DNS kaydı otomatik oluşur, sertifika birkaç dakikada hazırlanır).
2. `curl https://api.ornek.com/mode` → `{"mode":"shared"}` görünmeli.
3. **Ancak bundan sonra** `index.html` içinde iki yeri birlikte güncelleyin:
   - `const WORKER_URL = "https://api.ornek.com";`
   - CSP `connect-src` içindeki eski workers.dev adresi
   İkisinden biri eksik kalırsa tarayıcı tüm istekleri engeller.
4. Eski `*.workers.dev` adresi çalışmaya devam eder; isterseniz worker ayarlarından
   kapatabilirsiniz.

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
