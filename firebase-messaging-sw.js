importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyB2mBf3fW23x5OKy38WihlNAgiaCCzO-Qg',
  authDomain: 'vibesync-7892a.firebaseapp.com',
  projectId: 'vibesync-7892a',
  storageBucket: 'vibesync-7892a.firebasestorage.app',
  messagingSenderId: '942092059055',
  appId: '1:942092059055:web:ea4eee0cb77d92d250af5a',
  measurementId: 'G-R3E8WFV9CQ'
});

const messaging = firebase.messaging();
messaging.onBackgroundMessage((payload) => {
  const data = payload.data || {};
  const notification = payload.notification || {};
  const isCall = data.kind === 'call';
  self.registration.showNotification(notification.title || data.title || 'Vibesync', {
    body: notification.body || data.body || (isCall ? 'Incoming call' : 'You have a new message'),
    tag: `${data.kind || 'vibesync'}-${data.event_id || Date.now()}`,
    renotify: true,
    requireInteraction: isCall,
    data: { kind: data.kind || 'message', event_id: data.event_id || '', url: '/' }
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.focus();
        client.postMessage({ type: 'VIBESYNC_NOTIFICATION_OPEN', kind: event.notification.data?.kind, eventId: event.notification.data?.event_id });
        return;
      }
    }
    await clients.openWindow(target);
  })());
});
