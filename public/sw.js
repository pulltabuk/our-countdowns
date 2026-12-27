// Keeps a copy of the app on the phone so it opens instantly and works offline.
const C = "oc-shell-v1";
const KEEP = ["/", "/manifest.webmanifest", "/icon-180.png", "/fonts/bricolage-v10.woff2", "/fonts/instrument-v4.woff2"];

// What is kept is only the file and its type. The server's other headers (Vary above all) can stop a phone from
// recognising its own copy when it opens the app straight from it.
const plain = async (r) => (r.type === "opaque" ? r : new Response(await r.blob(), { headers: { "content-type": r.headers.get("content-type") || "" } }));

self.addEventListener("install", (e) => {
  // Do not use e.addRoutes() here (iOS 27's static routing), however good it looks for speed. A route to the kept copy
  // finds nothing on an iPhone that has only just started the app, and goes to the internet instead: every opening timed
  // on a real iPhone on 27 Dec 2026 said "network". WebKitGTK 2.52 is worse: it does not save a helper that has routes, so
  // closing the app loses it altogether (the iPhone does keep it: "network" is only reported when the helper is there).
  e.waitUntil(
    caches
      .open(C)
      .then((c) =>
        Promise.all(
          KEEP.map(async (u) => {
            const r = await fetch(u, { cache: u.startsWith("/fonts/") ? "default" : "no-cache" });
            if (!r.ok) throw new Error(u);
            await c.put(u, await plain(r));
          }),
        ),
      )
      .then(() => self.skipWaiting()),
  );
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
// how long this helper took, for the "Opening times" line in the menu
const took = { from: performance.timeOrigin };
self.addEventListener("message", (e) => {
  if (e.data && e.data.took && e.ports[0]) e.ports[0].postMessage(took);
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  const own = u.origin === self.location.origin;
  const font = /(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (!own && !font) return;
  if (own && (u.pathname.startsWith("/api") || u.pathname === "/version.json" || u.pathname === "/sw.js" || u.pathname === "/__tapped" || u.pathname === "/__badge" || u.searchParams.has("fresh"))) return;
  const opening = own && req.mode === "navigate";
  const key = opening || (own && u.pathname === "/") ? "/" : req;
  const first = opening && !took.asked;
  if (first) Object.assign(took, { asked: Date.now(), how: req.cache });
  e.respondWith(
    caches.open(C).then(async (c) => {
      // for the app's page, always ask the server: the ordinary cache is allowed to answer with an older copy
      const ask = () => (key === "/" && req.cache !== "reload" && req.cache !== "no-store" ? fetch("/", { cache: "no-cache" }) : fetch(req));
      const fresh = () =>
        ask().then((r) => {
          if (r.ok || r.type === "opaque") {
            const copy = r.clone();
            e.waitUntil(plain(copy).then((x) => c.put(key, x)).catch(() => {}));
          }
          return r;
        });
      // Opening the app always uses the kept copy, even if the phone asks for a reload: an update puts the new version
      // here before it reloads the page.
      if (!opening && (req.cache === "reload" || req.cache === "no-store")) return fresh();
      const hit = await c.match(key);
      if (first) took.found = Date.now();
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
