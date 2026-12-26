/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), {
    denylist: [/^\/api\//],
  }),
);

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((n) => n === 'pace-pages').map((n) => caches.delete(n))),
      ),
  );
});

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
  const rawUrl = (event.notification.data as { url?: string } | undefined)?.url ?? '/';
  let safeUrl: URL;
  try {
    const parsed = new URL(rawUrl, self.location.origin);
    safeUrl = parsed.origin === self.location.origin ? parsed : new URL('/', self.location.origin);
  } catch {
    safeUrl = new URL('/', self.location.origin);
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if ('navigate' in client) {
            await client.navigate(safeUrl.href).catch(() => {});
          }
          return client.focus();
        }
      }
      return self.clients.openWindow(safeUrl.href);
    }),
  );
});
