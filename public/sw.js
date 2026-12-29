// Swena — Service Worker v2
// tag/renotify/badge supprimés : certains mobiles remplacent silencieusement les notifs avec ces options

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(clients.claim()));

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let data;
  try {
    data = event.data.json();
  } catch {
    data = { title: "Swena", body: event.data.text(), url: "/" };
  }
  const options = {
    body: data.body || "",
    icon: "/apple-touch-icon.png",
    data: { url: data.url || "/accueil" },
  };
  event.waitUntil(Promise.all([
    self.registration.showNotification(data.title || "Swena", options),
    // Appli ouverte : la cloche se met à jour sans attendre
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => list.forEach((c) => c.postMessage({ type: "swena:notification" }))),
  ]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/accueil";
  const target = new URL(url, self.location.origin).href;
  // Appli déjà ouverte : on la ramène au premier plan et on lui demande d'ouvrir la page liée
  // (message, club, livre…). client.navigate échoue sur certains mobiles (iOS, onglet non
  // contrôlé) : c'est l'appli qui fait la navigation (écouteur dans AppShell).
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (list) => {
      const client = list.find((c) => c.url.startsWith(self.location.origin));
      if (client) {
        try { await client.focus(); } catch {}
        client.postMessage({ type: "swena:navigate", url });
        return;
      }
      return clients.openWindow(target);
    })
  );
});
