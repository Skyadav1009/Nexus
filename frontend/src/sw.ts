/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute, setCatchHandler } from 'workbox-routing';
import { CacheFirst, NetworkFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';
import { BackgroundSyncPlugin } from 'workbox-background-sync';

declare let self: ServiceWorkerGlobalScope;

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();

// Precache Vite-injected app shell assets
precacheAndRoute(self.__WB_MANIFEST || []);

// 1. StaleWhileRevalidate for GET /api/events
registerRoute(
  ({ request, url }) => request.method === 'GET' && url.pathname.startsWith('/api/events'),
  new StaleWhileRevalidate({
    cacheName: 'nexus-events-api-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 60,
        maxAgeSeconds: 60 * 60 * 24, // 24 hours
      }),
    ],
  })
);

// 2. CacheFirst for Cloudinary images & local generated posters (30 days, max 100 entries)
registerRoute(
  ({ request, url }) =>
    request.destination === 'image' &&
    (url.hostname.includes('res.cloudinary.com') ||
      url.pathname.startsWith('/src/assets/') ||
      url.pathname.startsWith('/uploads/')),
  new CacheFirst({
    cacheName: 'nexus-media-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 100,
        maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
      }),
    ],
  })
);

// 3. NetworkFirst for other GET /api/* calls (tickets, profile, notifications)
registerRoute(
  ({ request, url }) => request.method === 'GET' && url.pathname.startsWith('/api/'),
  new NetworkFirst({
    cacheName: 'nexus-api-dynamic',
    networkTimeoutSeconds: 5,
    plugins: [
      new ExpirationPlugin({
        maxEntries: 50,
        maxAgeSeconds: 60 * 60 * 24 * 3,
      }),
    ],
  })
);

// 4. Background Sync queue for offline event registration POST attempts
const bgSyncPlugin = new BackgroundSyncPlugin('nexus-registration-queue', {
  maxRetentionTime: 24 * 60, // retry for up to 24 hours
});

registerRoute(
  ({ request, url }) =>
    request.method === 'POST' && /^\/api\/events\/[^/]+\/register$/.test(url.pathname),
  new NetworkOnly({
    plugins: [bgSyncPlugin],
  }),
  'POST'
);

// Offline fallback for navigation requests
setCatchHandler(async ({ request }) => {
  if (request.destination === 'document') {
    const offline = await caches.match('/offline.html');
    if (offline) return offline;
  }
  return Response.error();
});

// Web Push Notifications
self.addEventListener('push', (event) => {
  const defaultData = {
    title: 'Nexus Events',
    body: 'You have a new campus event update.',
    url: '/student/notifications',
    tag: 'nexus-general',
  };

  let data = defaultData;
  if (event.data) {
    try {
      data = { ...defaultData, ...event.data.json() };
    } catch {
      data = { ...defaultData, body: event.data.text() };
    }
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: data.tag,
      data: { url: data.url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data as { url?: string })?.url || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client && client.url.includes(targetUrl)) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
