#!/usr/bin/env python3
"""Tạo sw.js: danh sách tệp lưu sẵn để đọc ngoại tuyến. Chạy lại mỗi khi sửa tệp nào của trang."""
import hashlib
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
files = ["index.html", "manifest.webmanifest"]
for folder in ("css", "js", "fonts", "icons", "data"):
    files += sorted(p.relative_to(ROOT).as_posix() for p in (ROOT / folder).rglob("*") if p.is_file() and p.suffix != ".txt" and "ban-dich" not in p.parts)
# Bản dịch khác chỉ lưu khi người đọc mở, nhưng vẫn tính vào mã phiên bản.
later = sorted(p.relative_to(ROOT).as_posix() for p in (ROOT / "data/ban-dich").rglob("*.json"))
digest = hashlib.sha256()
for name in files + later:
    digest.update(name.encode() + (ROOT / name).read_bytes())

(ROOT / "sw.js").write_text(f"""// Tệp này do tools/tao-sw.py tạo ra, đừng sửa tay.
const PREFIX = "loi-kinh-thanh-";
const CACHE = PREFIX + "{digest.hexdigest()[:12]}";
const FILES = {json.dumps(["./", *files[1:]], indent=2)};

self.addEventListener("install", (event) => {{
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, {{ cache: "no-cache" }})))).then(() => self.skipWaiting()));
}});

self.addEventListener("activate", (event) => {{
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
}});

self.addEventListener("fetch", (event) => {{
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;
  const key = event.request.mode === "navigate" ? "./" : event.request;
  event.respondWith(caches.open(CACHE).then(async (cache) => {{
    const hit = await cache.match(key, {{ ignoreSearch: true }});
    if (hit) return hit;
    const response = await fetch(event.request);
    if (response.ok && url.pathname.includes("/data/ban-dich/")) event.waitUntil(cache.put(event.request, response.clone()));
    return response;
  }}));
}});
""", "utf-8")
print(len(files), "tệp")
