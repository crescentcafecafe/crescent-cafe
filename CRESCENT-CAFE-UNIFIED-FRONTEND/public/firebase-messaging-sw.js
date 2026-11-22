/* Firebase web messaging is optional. Configuration is served by this same Next.js app. */
importScripts("/api/firebase-config");
importScripts("https://www.gstatic.com/firebasejs/12.6.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/12.6.0/firebase-messaging-compat.js");

const config = self.CRESCENT_FIREBASE_CONFIG || {};
if (config.apiKey && config.projectId && config.messagingSenderId && config.appId) {
  firebase.initializeApp(config);
  const messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => {
    const title = payload.notification?.title || payload.data?.title || "Crescent Cafe";
    const options = {
      body: payload.notification?.body || payload.data?.body || "You have an update from Crescent Cafe.",
      icon: "/assets/crescent-logo.jpg",
      badge: "/assets/crescent-logo.jpg",
      data: payload.data || {},
      tag: payload.data?.event_id || payload.data?.type || "crescent-update",
    };
    self.registration.showNotification(title, options);
  });
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = data.url || (data.order_id ? `/orders/${encodeURIComponent(data.order_id)}` : "/orders");
  const destination = new URL(target, self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(destination);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(destination);
  })());
});
