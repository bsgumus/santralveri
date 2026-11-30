/**
 * elektrikverileri.com — EPİAŞ proxy (Cloudflare Worker)
 *
 * İKİ MOD:
 *   • "user"   → Secret tanımlı DEĞİLSE: ziyaretçi kendi EPİAŞ hesabıyla giriş yapar
 *                (bugüne kadarki davranış; hiçbir şey değişmez).
 *   • "shared" → EPIAS_USERNAME + EPIAS_PASSWORD secret'ları tanımlıysa: relay
 *                kurumsal hesapla kendisi giriş yapar, ziyaretçi giriş yapmaz.
 *   Mod, secret'ların varlığından otomatik belirlenir. Secret eklendiği anda site
 *   girişsiz moda geçer; secret silinirse eski davranışa döner.
 *
 * UÇLAR:
 *   GET  /mode   → {mode:"user"|"shared"} — sayfa giriş ekranı gösterip göstermeyeceğini buradan öğrenir
 *   POST /login  → yalnız "user" modunda: EPİAŞ CAS'tan TGT alır, tarayıcıya döner
 *   POST /epias  → beyaz listedeki Şeffaflık uçlarına isteği iletir (+ kenar önbelleği)
 *
 * SAKLAMA: Hiçbir kimlik bilgisi ve TGT diske/KV'ye yazılmaz, loglanmaz.
 * Kurumsal TGT yalnızca isolate belleğinde tutulur — ÖNBELLEĞE KONMAZ (önbellek
 * içeriği başkasına servis edilebilir; oturum anahtarı asla oraya girmemeli).
 * Önbellek yalnızca kamuya açık EPİAŞ üretim verisini tutar ve anahtarında TGT yoktur.
 */

const CAS_URL = "https://giris.epias.com.tr/cas/v1/tickets";
const EPIAS_BASE = "https://seffaflik.epias.com.tr/electricity-service/v1/";

// İzin verilen Şeffaflık uçları
const PATHS = new Set([
  "generation/data/powerplant-list-for-date-range",
  "generation/data/realtime-generation",
]);

// İzin verilen siteler — yalnızca aracı gerçekten servis eden sayfalar.
// Yerel geliştirme girdileri (localhost / 127.0.0.1) bilerek KALDIRILDI;
// yerelde çalışmak için KURULUM.md'deki "Yerel test" bölümüne bakın.
const ORIGINS = [
  /^https:\/\/(www\.)?elektrikverileri\.(com|org)$/,
  /^https:\/\/bahadirsgumus\.github\.io$/,
  /^https:\/\/ember-labs-org\.github\.io$/,
  /^https:\/\/[a-z0-9-]+\.ember-energy\.org$/,
];

// ── Hız sınırı (IP başına, isolate belleğinde) ───────────────────
// NOT: sayaç veri merkezi/isolate başınadır — basit denemeleri yavaşlatır,
// dağıtık yükü durdurmaz. Asıl koruma aşağıdaki ÖNBELLEK: tekrar eden
// sorgular EPİAŞ'a hiç gitmez. Kesin sınır isteniyorsa worker'ı özel bir
// alan adına bağlayıp zone seviyesinde rate-limit kuralı tanımlayın.
const LIMITS = {
  login: { max: 8, windowMs: 60_000 },    // şifre denemesi
  data:  { max: 120, windowMs: 60_000 },  // ziyaretçi başına veri isteği
};
const _hits = new Map(); // "bucket|ip" → {n, t}

function rateLimited(bucket, ip) {
  const { max, windowMs } = LIMITS[bucket];
  const now = Date.now();
  if (_hits.size > 20_000) _hits.clear(); // bellek emniyeti
  const key = bucket + "|" + ip;
  const e = _hits.get(key);
  if (!e || now - e.t > windowMs) {
    _hits.set(key, { n: 1, t: now });
    return false;
  }
  e.n++;
  return e.n > max;
}

function corsHeaders(origin) {
  const ok = origin && ORIGINS.some((re) => re.test(origin));
  return {
    "Access-Control-Allow-Origin": ok ? origin : "https://elektrikverileri.com",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-TGT",
    "Access-Control-Max-Age": "86400",
    "Cache-Control": "no-store",
  };
}

function json(obj, status, cors, extra) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...cors, ...(extra || {}) },
  });
}

const isShared = (env) => !!(env && env.EPIAS_USERNAME && env.EPIAS_PASSWORD);

// ── EPİAŞ CAS girişi ─────────────────────────────────────────────
async function casLogin(username, password) {
  const r = await fetch(CAS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Accept": "text/plain" },
    body: new URLSearchParams({ username, password }),
    redirect: "manual",
  });
  if (r.status !== 201) return null;
  const location = r.headers.get("Location") || (await r.text());
  const tgt = location.replace(/\/+$/, "").split("/").pop().trim();
  return tgt && tgt.startsWith("TGT") ? tgt : null;
}

// Kurumsal TGT — yalnızca bellekte, ~50 dk
const _shared = { tgt: null, ts: 0 };
const TGT_MAX_AGE = 50 * 60_000;

async function sharedTgt(env, force) {
  if (!force && _shared.tgt && Date.now() - _shared.ts < TGT_MAX_AGE) return _shared.tgt;
  const tgt = await casLogin(env.EPIAS_USERNAME, env.EPIAS_PASSWORD);
  if (!tgt) {
    _shared.tgt = null;
    throw new Error("shared-login-failed");
  }
  _shared.tgt = tgt;
  _shared.ts = Date.now();
  return tgt;
}

// ── Kenar önbelleği ──────────────────────────────────────────────
// Anahtar yalnızca (uç + sorgu gövdesi) — TGT veya kullanıcı bilgisi İÇERMEZ,
// dolayısıyla aynı sorguyu yapan herkes aynı kamuya açık veriyi görür.
function cacheKey(path, payload) {
  const u = new URL("https://epias-cache.internal/" + path);
  u.searchParams.set("q", JSON.stringify(payload || {}));
  return new Request(u.toString(), { method: "GET" });
}

// Geçmiş veri değişmez → uzun; son günler EPİAŞ tarafından revize edilebilir → kısa.
function ttlSeconds(payload) {
  const end = String((payload && payload.endDate) || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) return 3600;
  const ageDays = (Date.now() - Date.parse(end + "T23:59:59+03:00")) / 86_400_000;
  return ageDays > 10 ? 30 * 24 * 3600 : 3600; // 30 gün : 1 saat
}

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request.headers.get("Origin"));
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    const ip = request.headers.get("CF-Connecting-IP") || "bilinmiyor";

    // Sayfanın giriş ekranı gösterip göstermeyeceğini öğrendiği uç
    if (url.pathname === "/mode") {
      return json({ mode: isShared(env) ? "shared" : "user" }, 200, cors);
    }

    if (request.method !== "POST") return json({ error: "POST bekleniyor" }, 405, cors);

    if (url.pathname === "/login") {
      if (isShared(env)) {
        return json({ error: "Bu kurulumda giriş gerekmiyor — sayfayı yenileyin" }, 403, cors);
      }
      if (rateLimited("login", ip)) {
        return json({ error: "Çok fazla giriş denemesi — lütfen 1 dakika sonra tekrar deneyin" }, 429, cors);
      }
      let body;
      try { body = await request.json(); } catch { return json({ error: "Geçersiz istek" }, 400, cors); }
      const { username, password } = body || {};
      if (!username || !password) return json({ error: "E-posta ve şifre gerekli" }, 400, cors);
      const tgt = await casLogin(username, password);
      if (!tgt) return json({ error: "Giriş başarısız — EPİAŞ e-posta/şifrenizi kontrol edin" }, 401, cors);
      return json({ tgt }, 200, cors);
    }

    if (url.pathname === "/epias") {
      if (rateLimited("data", ip)) {
        return json({ error: "Çok fazla istek — lütfen biraz bekleyip tekrar deneyin" }, 429, cors);
      }
      let body;
      try { body = await request.json(); } catch { return json({ error: "Geçersiz istek" }, 400, cors); }
      const { path, payload } = body || {};
      if (!PATHS.has(path)) return json({ error: "İzin verilmeyen uç: " + path }, 403, cors);

      const shared = isShared(env);
      let tgt;
      if (shared) {
        try {
          tgt = await sharedTgt(env);
        } catch {
          return json({ error: "Veri hesabına giriş yapılamadı — lütfen sonra tekrar deneyin" }, 503, cors);
        }
      } else {
        tgt = request.headers.get("X-TGT");
        if (!tgt || !tgt.startsWith("TGT")) return json({ error: "Oturum yok (TGT eksik)" }, 401, cors);
      }

      // 1) Önbellekte var mı? (yalnızca kamuya açık veri; anahtarda TGT yok)
      const cache = caches.default;
      const key = cacheKey(path, payload);
      const hit = await cache.match(key);
      if (hit) {
        const text = await hit.text();
        return new Response(text, {
          status: 200,
          headers: { "Content-Type": "application/json", ...cors, "X-Cache": "HIT" },
        });
      }

      // 2) EPİAŞ'tan çek
      const call = (t) => fetch(EPIAS_BASE + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "Accept-Language": "en",
          "TGT": t,
        },
        body: JSON.stringify(payload || {}),
      });

      let r = await call(tgt);
      // Kurumsal oturum süresi dolduysa bir kez tazeleyip yeniden dene
      if (shared && (r.status === 401 || r.status === 403)) {
        try {
          tgt = await sharedTgt(env, true);
          r = await call(tgt);
        } catch {
          return json({ error: "Veri hesabına giriş yapılamadı — lütfen sonra tekrar deneyin" }, 503, cors);
        }
      }
      const text = await r.text();

      // 3) Yalnızca başarılı yanıtları önbelleğe yaz
      if (r.ok && ctx && typeof ctx.waitUntil === "function") {
        const ttl = ttlSeconds(payload);
        const store = new Response(text, {
          headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${ttl}` },
        });
        ctx.waitUntil(cache.put(key, store));
      }

      return new Response(text, {
        status: r.status,
        headers: { "Content-Type": "application/json", ...cors, "X-Cache": "MISS" },
      });
    }

    return json({ error: "Bilinmeyen yol" }, 404, cors);
  },
};
