// Keeps a copy of the app on the phone so it opens instantly and works offline.
const C = "oc-shell-v1";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(C).then((c) => c.addAll(["/", "/manifest.webmanifest", "/icon-180.png", "/fonts/bricolage-v10.woff2", "/fonts/instrument-v4.woff2"])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      await self.clients.claim();
      // Christmas Day only: a phone still showing an older copy of the app is switched to the new one by itself, so nobody
      // has to tap anything to see the snow. Newer copies answer the question below and are left alone.
      const d = new Date();
      if (d.getMonth() !== 11 || d.getDate() !== 25) return;
      for (const w of await self.clients.matchAll({ type: "window" })) {
        const answered = await new Promise((done) => {
          const ch = new MessageChannel();
          ch.port1.onmessage = () => done(true);
          setTimeout(() => done(false), 500);
          w.postMessage({ snowReady: true }, [ch.port2]);
        });
        // not waited for: the page cannot load until this has finished
        if (!answered) w.navigate(w.url).catch(() => {});
      }
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  const own = u.origin === self.location.origin;
  const font = /(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (!own && !font) return;
  if (own && (u.pathname.startsWith("/api") || u.pathname === "/version.json" || u.pathname === "/sw.js" || u.pathname === "/__tapped" || u.pathname === "/__badge" || u.searchParams.has("fresh"))) return;
  const key = own && (req.mode === "navigate" || u.pathname === "/") ? "/" : req;
  e.respondWith(
    caches.open(C).then(async (c) => {
      const fresh = () =>
        fetch(req).then((r) => {
          if (r.ok || r.type === "opaque") c.put(key, r.clone());
          return r;
        });
      if (req.cache === "reload" || req.cache === "no-store") return fresh();
      const hit = await c.match(key);
      if (hit) {
        // Font files never change (a new one gets a new name). Everything else is refreshed, but a few seconds later, so
        // the phone is not downloading the whole app again while it is trying to open it.
        if (!font && !u.pathname.startsWith("/fonts/")) e.waitUntil(new Promise((d) => setTimeout(d, 4000)).then(fresh).catch(() => {}));
        return hit;
      }
      return fresh();
    }),
  );
});

// A notification arrives: show it, and when tapped open the app on the event it is about.
// The event is also left as a note in the cache, in case the app was asleep and misses the message.
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch (x) {}
  e.waitUntil(
    (async () => {
      try {
        await self.registration.showNotification(d.title || "Our Countdowns", { body: d.body || "", icon: "/icon-180.png", badge: "/icon-180.png", data: { id: d.id || "" }, tag: d.id || undefined });
      } finally {
        // The red number on the app's home-screen icon: one more for each notification that arrives while the app is
        // closed. The running tally is kept in the cache; the app corrects it to the true unread count when it is opened.
        try {
          const c = await caches.open(C);
          const hit = await c.match("/__badge");
          const n = (hit ? Number(await hit.text()) || 0 : 0) + 1;
          await c.put("/__badge", new Response(String(n)));
          if (self.navigator && self.navigator.setAppBadge) await self.navigator.setAppBadge(n);
        } catch (x) {}
      }
    })(),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const id = String((e.notification.data && e.notification.data.id) || "");
  e.waitUntil(
    (async () => {
      await caches.open(C).then((c) => c.put("/__tapped", new Response(JSON.stringify({ id, t: Date.now() })))).catch(() => {});
      const cs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (!cs.length) return self.clients.openWindow("/?open=" + encodeURIComponent(id || "activity"));
      cs.forEach((c) => c.postMessage({ tapped: id || "activity" }));
      return cs[0].focus().catch(() => {});
    })(),
  );
});
