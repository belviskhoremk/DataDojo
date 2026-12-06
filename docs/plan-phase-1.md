# Phase 1: runtimes

- `python.worker.ts` (Pyodide) and `r-client.ts` (webR), both implementing `EngineAPI`.
- `runner.ts`: run, runWithChecks, reset, loadDatasets, preload; timeouts recreate the runtime.
- Plots: matplotlib Agg to PNG plus figure structure; webR canvas plus ggplot structure.
- `scripts/check-packages.ts` writes `docs/package-matrix.md`.
- Playground page with a persistent session.
- Done when: integration tests run snippets, plots and datasets in both runtimes.
