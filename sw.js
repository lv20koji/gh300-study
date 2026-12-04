/* Service Worker: アプリ本体と問題データをキャッシュし、オフラインでも動くようにする。
   questions.json はネットワーク優先（問題の更新を取り込みやすく）、
   それ以外は stale-while-revalidate（キャッシュを即返しつつ裏で更新し、
   次回起動時に新しいコードへ寄せる。CACHE_NAME の上げ忘れでも古いまま固定されない）。
   ※ app.js / sw.js を更新したら CACHE_NAME も上げること（初回反映を確実にするため）。 */
const CACHE_NAME = "study-app-v7";
const APP_SHELL = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-180.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;

  if (url.pathname.endsWith("questions.json")) {
    // 問題データはネットワーク優先、失敗したらキャッシュ。
    // エラーレスポンス（404/500等）はキャッシュしない
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // それ以外は stale-while-revalidate：キャッシュがあれば即返し、
  // 裏でネットワークから取り直してキャッシュを更新する
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const network = fetch(event.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => cached);
      event.waitUntil(network.catch(() => {}));
      return cached || network;
    })
  );
});
