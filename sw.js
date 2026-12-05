
// 🔱 MAHADEV ASTROLOGER MA - MASTER SERVICE WORKER
// PWA Offline Cache + Firebase Background Messaging

/* =====================================================
   1. FIREBASE SDK
===================================================== */

importScripts(
  'https://www.gstatic.com/firebasejs/9.22.0/firebase-app-compat.js'
);

importScripts(
  'https://www.gstatic.com/firebasejs/9.22.0/firebase-messaging-compat.js'
);

/* =====================================================
   2. FIREBASE INITIALIZATION
===================================================== */

const firebaseConfig = {
  apiKey: "AIzaSyAgcfrzQm6wezgtU5Q5BP8wxXatmoWqYrw",
  authDomain: "mahadev-astrologer.firebaseapp.com",
  databaseURL: "https://mahadev-astrologer-default-rtdb.firebaseio.com",
  projectId: "mahadev-astrologer",
  storageBucket: "mahadev-astrologer.firebasestorage.app",
  messagingSenderId: "559664802739",
  appId: "1:559664802739:web:4285f4dc461f570cc2b9c6"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const messaging = firebase.messaging();

/* =====================================================
   3. FIREBASE BACKGROUND MESSAGE HANDLER
===================================================== */

messaging.onBackgroundMessage((payload) => {

  console.log("🔱 Background Notification Received");

  const notificationData = payload.notification || {};
  const data = payload.data || {};

  const notificationTitle =
    notificationData.title || "MAHADEV ASTROLOGER MA";

  const notificationOptions = {
    body: notificationData.body || "A new update is available.",
    icon: "https://res.cloudinary.com/dya3yxgch/image/upload/f_auto,q_auto,w_150/v1769705192/logo_bdmvwv.png",
    badge: "https://res.cloudinary.com/dya3yxgch/image/upload/f_auto,q_auto,w_150/v1769705192/logo_bdmvwv.png",
    data: {
      url: data.url || "/"
    }
  };

  return self.registration.showNotification(
    notificationTitle,
    notificationOptions
  );
});

/* =====================================================
   4. OFFLINE CACHE CONFIGURATION
===================================================== */

const CACHE_NAME = "mahadev-astro-v2";

const ASSETS_TO_CACHE = [
  "/",
  "/index.html",
  "/assets/css/style.css",
  "/assets/js/script.js",
  "/assets/js/translations.js",
  "/assets/js/layout.js"
];

/* =====================================================
   5. INSTALL EVENT
===================================================== */

self.addEventListener("install", (event) => {

  event.waitUntil(
    (async () => {

      const cache = await caches.open(CACHE_NAME);

      console.log("🔱 Pre-caching Website Assets");

      // Individual caching prevents one failed asset
      // from failing the entire installation.

      await Promise.all(
        ASSETS_TO_CACHE.map(async (asset) => {

          try {
            await cache.add(asset);
          } catch (error) {
            console.warn("🔱 Cache skipped:", asset);
          }

        })
      );

      await self.skipWaiting();

    })()
  );

});

/* =====================================================
   6. FETCH EVENT - OFFLINE SUPPORT
===================================================== */

self.addEventListener("fetch", (event) => {

  const request = event.request;

  // Only handle same-origin GET requests.
  if (
    request.method !== "GET" ||
    new URL(request.url).origin !== self.location.origin
  ) {
    return;
  }

  event.respondWith(

    caches.match(request).then((cachedResponse) => {

      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(request).catch(async () => {

        // Offline navigation fallback
        if (request.mode === "navigate") {

          const fallback = await caches.match("/index.html");

          if (fallback) {
            return fallback;
          }

        }

        return Response.error();

      });

    })

  );

});

/* =====================================================
   7. ACTIVATE EVENT - CACHE CLEANUP
===================================================== */

self.addEventListener("activate", (event) => {

  event.waitUntil(

    (async () => {

      const cacheNames = await caches.keys();

      await Promise.all(

        cacheNames.map((cacheName) => {

          // Delete only this website's older caches.
          if (
            cacheName.startsWith("mahadev-astro-") &&
            cacheName !== CACHE_NAME
          ) {

            console.log("🔱 Removing Old Cache:", cacheName);

            return caches.delete(cacheName);

          }

        })

      );

      await self.clients.claim();

      console.log("🔱 MAHADEV SERVICE WORKER ACTIVATED");

    })()

  );

});

/* =====================================================
   8. NOTIFICATION CLICK HANDLER
===================================================== */

self.addEventListener("notificationclick", (event) => {

  event.notification.close();

  event.waitUntil(

    (async () => {

      const rawUrl = event.notification.data?.url || "/";

      let targetUrl = "/";

      try {

        const parsedUrl = new URL(rawUrl, self.location.origin);

        // Prevent opening external websites.
        if (parsedUrl.origin === self.location.origin) {
          targetUrl = parsedUrl.href;
        }

      } catch (error) {

        targetUrl = "/";

      }

      await self.clients.openWindow(targetUrl);

    })()

  );

});
