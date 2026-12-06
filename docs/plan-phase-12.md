# Phase 12: PWA, backup, polish, tutor

- vite-plugin-pwa with runtime caching of the runtime CDNs; COI headers through the service worker.
- JSON export and import of all progress.
- Optional AI tutor, off by default, key stored locally.
- Playwright e2e: session with R and Python items, lab step, pack download, persistence, backup.

## Status (complete)

- **PWA:** app shell precached; datasets, packs and figures cached on first use; Pyodide, webR and package
  downloads cached from their CDNs. Checked on the production build: after one online visit, `/`, `/learn`
  and `/projects` load offline.
- **Cross-origin isolation:** headers from Vite in dev and preview, and from the service worker
  (`public/coi-sw-headers.js`) on hosts that cannot set them. Checked on a plain static server that sends
  no COOP or COEP headers: once the service worker controls the page, `crossOriginIsolated` is true,
  online and offline.
- **Backup:** JSON export and import of all progress (covered by e2e).
- **AI tutor:** optional, off by default, the learner's own key stored only in IndexedDB; hints never
  include full solutions.
- **Content completion:** F1 to F5 were the last modules below 3 items per skill. 60 items added
  (F1 Workflow 17, F2 7, F3 12, F4 6, F5 18) plus 21 cards; all 56 modules are now marked complete.
- **Totals:** 1,127 exercises, 533 cards, 17 labs, 14 project packs, 19 use cases, 30 gallery examples,
  109 Rosetta rows, 20 ecosystem entries.
