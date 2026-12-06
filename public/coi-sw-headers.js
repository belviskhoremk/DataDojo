/*
 * Imported by the PWA service worker. Adds cross-origin isolation headers to
 * page navigations, for static hosts that cannot set COOP and COEP themselves.
 * Hosts that do set them (vite dev and preview) are unaffected.
 */
self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.mode !== "navigate") return;
  event.respondWith(
    fetch(req)
      .catch(function () {
        return caches.match("/index.html", { ignoreSearch: true });
      })
      .then(function (res) {
        if (!res || res.status === 0) return res;
        var headers = new Headers(res.headers);
        headers.set("Cross-Origin-Opener-Policy", "same-origin");
        headers.set("Cross-Origin-Embedder-Policy", "require-corp");
        return new Response(res.body, { status: res.status, statusText: res.statusText, headers: headers });
      }),
  );
});
