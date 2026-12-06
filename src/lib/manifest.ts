import { useEffect, useState } from "react";
import type { Manifest } from "../content/schemas";

let cache: Promise<Manifest> | null = null;

export function loadManifest(): Promise<Manifest> {
  cache ??= fetch(`${import.meta.env.BASE_URL}data/manifest.json`).then((r) => {
    if (!r.ok) throw new Error("No data manifest. Run npm run data:build.");
    return r.json();
  });
  return cache;
}

export function useManifest(): Manifest | null {
  const [m, setM] = useState<Manifest | null>(null);
  useEffect(() => {
    loadManifest().then(setM, () => setM({ generated: "", datasets: [] }));
  }, []);
  return m;
}
