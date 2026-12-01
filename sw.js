// Memoria offline support: after the first load the demo keeps working without network.
const C = "memoria-v5";
const B = new URL(self.registration.scope).pathname.replace(/\/$/, "");
const PAGES = ["/", "/presentar", "/memoria", "/senales", "/aprendizaje", "/metodo", "/planeacion/insumos", "/planeacion/priorizacion", "/planeacion/datos", "/planeacion/seleccion", "/auditoria", "/auditoria/detalle", "/auditoria/expediente", "/perfil", "/entrar", "/traslado", "/traslado/documento", "/pendientes"].map((p) => B + p);
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(C).then(async (c) => {
    const put = (u) => fetch(u, { credentials: "include" }).then((r) => r.ok && !r.redirected && c.put(u, r)).catch(() => {});
    let files = [];
    try { files = await (await fetch(B + "/data/_archivos.json", { credentials: "include" })).json(); } catch {}
    await Promise.all([...PAGES, ...files.map((f) => B + "/data/" + f)].map(put));
  }));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.includes("/api/") || url.pathname.includes("/acceso")) return;
  const immutable = url.pathname.includes("/_next/static/") || url.pathname.includes("/data/");
  if (immutable) {
    e.respondWith(caches.open(C).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    }));
    return;
  }
  // Pages and RSC payloads: network first, cache fallback.
  e.respondWith((async () => {
    const c = await caches.open(C);
    const rsc = req.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
    const path = url.pathname.replace(/\/$/, "") || "/";
    const key = rsc ? path + "::rsc" : path;
    try {
      const r = await fetch(req);
      if (r.ok && !r.redirected) c.put(key, r.clone());
      return r;
    } catch {
      const hit = (await c.match(key)) || (rsc ? undefined : await c.match(B + "/"));
      if (hit) return hit;
      return new Response("Sin conexión", { status: 503 });
    }
  })());
});
