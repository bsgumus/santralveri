#!/usr/bin/env python3
"""YEREL TEST içindir — worker.js'in Python taklidi (port 8799).

Kullanım:
  python3 yerel-test-proxy.py                  # "user" modu: ziyaretçi kendi hesabıyla girer
  python3 yerel-test-proxy.py --shared         # "shared" modu: relay kurumsal hesapla girer
                                               #   (EPIAS_USERNAME / EPIAS_PASSWORD ortam değişkenleri)
  python3 yerel-test-proxy.py --shared --stub  # shared + gerçek EPİAŞ'a gitmeden sahte veri

Siteyi yerelde denemek için:
  1) Bu dosyayı çalıştır
  2) Ayrı terminalde:  python3 -m http.server 8798
  3) Tarayıcıda:       http://localhost:8798/?api=http://localhost:8799
     (?api= yalnızca localhost'ta çalışır; canlı sitede yok sayılır.)

GitHub'a yüklenmesi şart değildir; sunucuda çalışmaz, zararı da olmaz.
"""
import json
import math
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = 8799
SHARED = "--shared" in sys.argv
STUB = "--stub" in sys.argv
CAS_URL = "https://giris.epias.com.tr/cas/v1/tickets"
EPIAS_BASE = "https://seffaflik.epias.com.tr/electricity-service/v1/"
PATHS = {
    "generation/data/powerplant-list-for-date-range",
    "generation/data/realtime-generation",
}
CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-TGT",
    "Cache-Control": "no-store",
}
_cache = {}            # (path, gövde) → yanıt  (worker'daki kenar önbelleğinin karşılığı)
_shared_tgt = {"v": None}


def cas_login(username, password):
    req = urllib.request.Request(
        CAS_URL,
        data=urllib.parse.urlencode({"username": username, "password": password}).encode(),
        headers={"Content-Type": "application/x-www-form-urlencoded", "Accept": "text/plain"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            loc = resp.headers.get("Location") or resp.read().decode()
    except urllib.error.HTTPError:
        return None
    tgt = loc.rstrip("/").rsplit("/", 1)[-1].strip()
    return tgt if tgt.startswith("TGT") else None


def get_shared_tgt():
    if STUB:
        return "TGT-STUB"
    if _shared_tgt["v"]:
        return _shared_tgt["v"]
    u, p = os.environ.get("EPIAS_USERNAME"), os.environ.get("EPIAS_PASSWORD")
    if not (u and p):
        return None
    _shared_tgt["v"] = cas_login(u, p)
    return _shared_tgt["v"]


def stub_items(payload):
    """Gerçek EPİAŞ'a gitmeden makul görünen saatlik veri üretir."""
    pid = payload.get("powerPlantId")
    if pid is None:  # santral listesi
        return [
            {"id": 2227, "name": "CENAL TES-40W000000011482P-2227", "shortName": "CENAL TES", "eic": "40W000000011482P"},
            {"id": 2579, "name": "KARAPINAR YEKA-1 GES-40W000000015303V-2579", "shortName": "KARAPINAR YEKA-1 GES", "eic": "40W000000015303V"},
            {"id": 2798, "name": "KARAPINAR YEKA-1 MEKE GES-40W000000015303V-2798", "shortName": "KARAPINAR YEKA-1 MEKE GES", "eic": "40W000000015303V"},
        ]
    d0 = date.fromisoformat(payload["startDate"][:10])
    d1 = date.fromisoformat(payload["endDate"][:10])
    out, d = [], d0
    while d <= d1:
        for h in range(24):
            base = 1200 if pid == 2227 else 400
            v = base + 100 * math.sin(h / 3.8) if pid == 2227 else max(0.0, base * math.sin((h - 6) / 12 * math.pi))
            out.append({"date": f"{d.isoformat()}T{h:02d}:00:00+03:00", "total": round(v, 2)})
        d += timedelta(days=1)
    return out


class Handler(BaseHTTPRequestHandler):
    def _send(self, status, obj_or_bytes, extra=None):
        body = obj_or_bytes if isinstance(obj_or_bytes, bytes) else json.dumps(obj_or_bytes).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        for k, v in {**CORS, **(extra or {})}.items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        for k, v in CORS.items():
            self.send_header(k, v)
        self.end_headers()

    def do_GET(self):
        if self.path == "/mode":
            self._send(200, {"mode": "shared" if SHARED else "user"})
        else:
            self._send(404, {"error": "Bilinmeyen yol"})

    def do_POST(self):
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        except ValueError:
            self._send(400, {"error": "Geçersiz istek"})
            return

        if self.path == "/login":
            if SHARED:
                self._send(403, {"error": "Bu kurulumda giriş gerekmiyor — sayfayı yenileyin"})
                return
            u, p = body.get("username"), body.get("password")
            if not u or not p:
                self._send(400, {"error": "E-posta ve şifre gerekli"})
                return
            tgt = cas_login(u, p)
            if not tgt:
                self._send(401, {"error": "Giriş başarısız — EPİAŞ e-posta/şifrenizi kontrol edin"})
                return
            self._send(200, {"tgt": tgt})

        elif self.path == "/epias":
            path = body.get("path")
            payload = body.get("payload") or {}
            if path not in PATHS:
                self._send(403, {"error": f"İzin verilmeyen uç: {path}"})
                return
            if SHARED:
                tgt = get_shared_tgt()
                if not tgt:
                    self._send(503, {"error": "Veri hesabına giriş yapılamadı — EPIAS_USERNAME/PASSWORD tanımlı mı?"})
                    return
            else:
                tgt = self.headers.get("X-TGT", "")
                if not tgt.startswith("TGT"):
                    self._send(401, {"error": "Oturum yok (TGT eksik)"})
                    return

            key = (path, json.dumps(payload, sort_keys=True))
            if key in _cache:
                self._send(200, _cache[key], {"X-Cache": "HIT"})
                return

            if STUB:
                data = json.dumps({"items": stub_items(payload)}).encode()
                _cache[key] = data
                self._send(200, data, {"X-Cache": "MISS"})
                return

            req = urllib.request.Request(
                EPIAS_BASE + path,
                data=json.dumps(payload).encode(),
                headers={"Content-Type": "application/json", "Accept": "application/json",
                         "Accept-Language": "en", "TGT": tgt},
            )
            try:
                with urllib.request.urlopen(req, timeout=120) as resp:
                    data = resp.read()
                _cache[key] = data
                self._send(resp.status, data, {"X-Cache": "MISS"})
            except urllib.error.HTTPError as e:
                self._send(e.code, e.read() or b'{"error":"EPIAS hatasi"}')
        else:
            self._send(404, {"error": "Bilinmeyen yol"})

    def log_message(self, fmt, *args):
        print(fmt % args)


if __name__ == "__main__":
    mode = "shared" if SHARED else "user"
    print(f"Test proxy: http://localhost:{PORT}  | mod: {mode}{' | SAHTE VERİ' if STUB else ''}  (Ctrl+C ile kapat)")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
