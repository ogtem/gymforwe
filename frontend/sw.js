const CACHE_NAME = "gym-v10";

// ?v= değerleri index.html'dekilerle aynı tutulmalı (deploy'da birlikte artır).
const PRECACHE_URLS = [
    "/",
    "/index.html",
    "/style.css?v=26",
    "/script.js?v=26",
    "/manifest.json",
    "/icons/icon-192.png",
    "/icons/icon-512.png",
    "/fonts/barlow-600-latin.woff2",
    "/fonts/barlow-600-latinext.woff2",
    "/fonts/barlow-700-latin.woff2",
    "/fonts/barlow-700-latinext.woff2",
    "/fonts/barlow-800-latin.woff2",
    "/fonts/barlow-800-latinext.woff2",
    "/gsap.min.js"
];

self.addEventListener("install", function (event) {
    event.waitUntil(
        caches.open(CACHE_NAME).then(function (cache) {
            return cache.addAll(PRECACHE_URLS);
        })
    );

    self.skipWaiting();
});

self.addEventListener("activate", function (event) {
    event.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(
                keys
                    .filter(function (key) {
                        return key !== CACHE_NAME;
                    })
                    .map(function (key) {
                        return caches.delete(key);
                    })
            );
        }).then(function () {
            return self.clients.claim();
        })
    );
});

self.addEventListener("fetch", function (event) {
    const url = new URL(event.request.url);

    // API istekleri asla cache'lenmez — antrenman verisi her zaman canlı gelsin,
    // token'lı yanıtlar diskte kalmasın.
    if (event.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) {
        return;
    }

    // Statik dosyalar: önce ağ (deploy sonrası eski JS/CSS'e takılı kalmamak için),
    // ağ yoksa cache'ten sun (çevrimdışı açılış).
    event.respondWith(
        fetch(event.request)
            .then(function (response) {
                if (response.ok) {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then(function (cache) {
                        cache.put(event.request, copy);
                    });
                }
                return response;
            })
            .catch(function () {
                return caches.match(event.request).then(function (cached) {
                    return cached || caches.match("/index.html");
                });
            })
    );
});
