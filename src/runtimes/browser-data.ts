import type { DataSource } from "./protocol";

/** Fetches bundled datasets from /data, caching the manifest. The service worker caches files. */
export function browserDataSource(base = `${self.location.origin}${import.meta.env.BASE_URL}`): DataSource {
  let manifest: Promise<{ datasets: { name: string; files: { path: string }[] }[] }> | null = null;
  return {
    manifest() {
      manifest ??= fetch(`${base}data/manifest.json`).then((r) => {
        if (!r.ok) throw new Error("Could not load the data manifest. Run `npm run data:build`.");
        return r.json();
      });
      return manifest;
    },
    async read(path: string) {
      const r = await fetch(`${base}data/${path}`);
      if (!r.ok) throw new Error(`Could not load data file ${path} (${r.status}).`);
      return new Uint8Array(await r.arrayBuffer());
    },
  };
}
