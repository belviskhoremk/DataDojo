import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import path from "node:path";
import { readRawContent } from "./scripts/lib/content-files.ts";

const isolationHeaders = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

/** Exposes everything under content/ as one JSON module: `virtual:dojo-content`. */
function dojoContent(): Plugin {
  const id = "virtual:dojo-content";
  const resolved = "\0" + id;
  const root = path.resolve(import.meta.dirname, "content");
  return {
    name: "dojo-content",
    resolveId(source) {
      return source === id ? resolved : null;
    },
    load(loadId) {
      if (loadId !== resolved) return null;
      const raw = readRawContent(root);
      for (const f of raw.files) this.addWatchFile(f);
      return `export default ${JSON.stringify(raw.content)};`;
    },
    handleHotUpdate(ctx) {
      if (ctx.file.startsWith(root)) {
        const mod = ctx.server.moduleGraph.getModuleById(resolved);
        if (mod) {
          ctx.server.moduleGraph.invalidateModule(mod);
          ctx.server.ws.send({ type: "full-reload" });
        }
        return [];
      }
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    dojoContent(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg"],
      manifest: {
        name: "DataDojo",
        short_name: "DataDojo",
        description: "Daily data science practice in R and Python, on real data.",
        theme_color: "#0f172a",
        background_color: "#0f172a",
        display: "standalone",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        globIgnores: ["**/packs/**", "**/data/**", "**/figures/**"],
        importScripts: ["coi-sw-headers.js"],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => ["/data/", "/packs/", "/figures/"].some((p) => url.pathname.startsWith(p)),
            handler: "CacheFirst",
            options: { cacheName: "dojo-data", expiration: { maxEntries: 500 } },
          },
          {
            // PGlite's WebAssembly and data files are too large to precache; cache them on first use.
            urlPattern: ({ url }) => url.origin === self.location.origin && /\.(wasm|data)$/.test(url.pathname),
            handler: "CacheFirst",
            options: { cacheName: "dojo-wasm", expiration: { maxEntries: 20 } },
          },
          {
            urlPattern: ({ url }) =>
              ["cdn.jsdelivr.net", "webr.r-wasm.org", "repo.r-wasm.org", "files.pythonhosted.org", "pypi.org"].includes(url.hostname),
            handler: "CacheFirst",
            options: { cacheName: "dojo-runtimes", expiration: { maxEntries: 2000 }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
  server: { headers: isolationHeaders },
  preview: { headers: isolationHeaders },
  worker: { format: "es" },
  optimizeDeps: { exclude: ["pyodide", "webr", "@electric-sql/pglite"] },
  build: { target: "es2022", chunkSizeWarningLimit: 4000 },
});
