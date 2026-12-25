self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  // iPhone withdraws permission from apps that receive a push and show nothing.
  let message = { title: "Buongiorno!", body: "Due minuti di stretching? Tocca per segnarlo." };
  try { message = event.data.json(); } catch { /* keep the default text */ }
  event.waitUntil(self.registration.showNotification(message.title, { body: message.body, icon: "/icon-192.png", tag: "promemoria" }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (open) return open.focus();
    return self.clients.openWindow("/");
  })());
});
