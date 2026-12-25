/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { NetworkFirst } from 'workbox-strategies';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

registerRoute(
  new NavigationRoute(
    new NetworkFirst({
      cacheName: 'pace-pages',
      networkTimeoutSeconds: 2,
    }),
    { denylist: [/^\/api\//] },
  ),
);

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

self.addEventListener('push', (event) => {
  let payload: { title?: string; body?: string; url?: string; tag?: string } = {};
  try {
    payload = event.data ? (event.data.json() as typeof payload) : {};
  } catch {
    payload = {
      title: 'PACE',
      body: event.data?.text() ?? 'Bugünkü alışkanlıkların seni bekliyor.',
    };
  }

  const title = payload.title ?? 'PACE — Günlük Hatırlatma';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body ?? 'Küçük bir adımla düzenini koru.',
      icon: '/assets/icons/pace-192.png',
      badge: '/assets/icons/pace-192.png',
      tag: payload.tag ?? 'pace-push',
      data: { url: payload.url ?? '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data as { url?: string } | undefined)?.url ?? '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
