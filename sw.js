// Tệp này do tools/tao-sw.py tạo ra, đừng sửa tay.
const PREFIX = "loi-kinh-thanh-";
const CACHE = PREFIX + "510bbeee4307";
const FILES = [
  "./",
  "manifest.webmanifest",
  "css/app.css",
  "js/app.js",
  "fonts/chu-cao-sans-latin-300-italic.woff2",
  "fonts/chu-cao-sans-latin-400-normal.woff2",
  "fonts/chu-cao-sans-latin-500-normal.woff2",
  "fonts/chu-cao-sans-latin-600-normal.woff2",
  "fonts/chu-cao-sans-latin-700-normal.woff2",
  "fonts/chu-cao-sans-vietnamese-300-italic.woff2",
  "fonts/chu-cao-sans-vietnamese-400-normal.woff2",
  "fonts/chu-cao-sans-vietnamese-500-normal.woff2",
  "fonts/chu-cao-sans-vietnamese-600-normal.woff2",
  "fonts/chu-cao-sans-vietnamese-700-normal.woff2",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon.svg",
  "data/nhan-vat.json",
  "data/sach/01.json",
  "data/sach/02.json",
  "data/sach/03.json",
  "data/sach/04.json",
  "data/sach/05.json",
  "data/sach/06.json",
  "data/sach/07.json",
  "data/sach/08.json",
  "data/sach/09.json",
  "data/sach/10.json",
  "data/sach/11.json",
  "data/sach/12.json",
  "data/sach/13.json",
  "data/sach/14.json",
  "data/sach/15.json",
  "data/sach/16.json",
  "data/sach/17.json",
  "data/sach/18.json",
  "data/sach/19.json",
  "data/sach/20.json",
  "data/sach/21.json",
  "data/sach/22.json",
  "data/sach/23.json",
  "data/sach/24.json",
  "data/sach/25.json",
  "data/sach/26.json",
  "data/sach/27.json",
  "data/sach/28.json",
  "data/sach/29.json",
  "data/sach/30.json",
  "data/sach/31.json",
  "data/sach/32.json",
  "data/sach/33.json",
  "data/sach/34.json",
  "data/sach/35.json",
  "data/sach/36.json",
  "data/sach/37.json",
  "data/sach/38.json",
  "data/sach/39.json",
  "data/sach/40.json",
  "data/sach/41.json",
  "data/sach/42.json",
  "data/sach/43.json",
  "data/sach/44.json",
  "data/sach/45.json",
  "data/sach/46.json",
  "data/sach/47.json",
  "data/sach/48.json",
  "data/sach/49.json",
  "data/sach/50.json",
  "data/sach/51.json",
  "data/sach/52.json",
  "data/sach/53.json",
  "data/sach/54.json",
  "data/sach/55.json",
  "data/sach/56.json",
  "data/sach/57.json",
  "data/sach/58.json",
  "data/sach/59.json",
  "data/sach/60.json",
  "data/sach/61.json",
  "data/sach/62.json",
  "data/sach/63.json",
  "data/sach/64.json",
  "data/sach/65.json",
  "data/sach/66.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "no-cache" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;
  const key = event.request.mode === "navigate" ? "./" : event.request;
  event.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(key, { ignoreSearch: true });
    if (hit) return hit;
    const response = await fetch(event.request);
    if (response.ok && url.pathname.includes("/data/ban-dich/")) event.waitUntil(cache.put(event.request, response.clone()));
    return response;
  }));
});
