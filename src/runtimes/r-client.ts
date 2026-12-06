import { WebR } from "webr";
import harness from "../grading/r/dojo_checks.R?raw";
import type { Canonical } from "../grading/canonical";
import { browserDataSource } from "./browser-data";
import { TimeoutError, type CustomResult, type DataPreview, type EngineAPI, type ExecResult, type PlotSpec } from "./protocol";
import { REngine } from "./r-engine";

async function imageToDataUrl(img: unknown): Promise<string> {
  const bmp = img as ImageBitmap;
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0);
  bmp.close?.();
  return canvas.toDataURL("image/png");
}

/**
 * R runtime client. webR runs R in its own Web Worker; this wrapper owns the
 * WebR instance, applies timeouts, and recreates webR when a run times out.
 */
export class RClient implements EngineAPI {
  readonly language = "r" as const;
  private enginePromise: Promise<{ engine: REngine; webR: WebR }> | null = null;

  constructor(
    private onStatus: (m: string) => void,
    private onRestart: () => void,
  ) {}

  private engine(): Promise<REngine> {
    this.enginePromise ??= (async () => {
      this.onStatus("Starting R (webR)");
      const webR = new WebR({ interactive: false });
      await webR.init();
      const engine = new REngine(webR, browserDataSource(), { graphics: true, imageToDataUrl, onStatus: this.onStatus });
      await engine.setup(harness);
      this.onStatus("R ready");
      return { engine, webR };
    })().catch((e) => {
      this.enginePromise = null;
      throw e;
    });
    return this.enginePromise.then((x) => x.engine);
  }

  restart(): void {
    const old = this.enginePromise;
    this.enginePromise = null;
    old?.then(({ webR }) => webR.close()).catch(() => {});
    this.onRestart();
  }

  private async timed<T>(p: Promise<T>, timeoutMs?: number): Promise<T> {
    if (!timeoutMs) return p;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new TimeoutError(Math.round(timeoutMs / 1000)));
        this.restart();
      }, timeoutMs);
    });
    try {
      return await Promise.race([p, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  async preload(packages: string[]) {
    return (await this.engine()).preload(packages);
  }
  async loadDatasets(names: string[]) {
    return (await this.engine()).loadDatasets(names);
  }
  async newEnv(id: string) {
    return (await this.engine()).newEnv(id);
  }
  async dropEnv(id: string) {
    return (await this.engine()).dropEnv(id);
  }
  async exec(envId: string, code: string, opts: { images?: boolean; timeoutMs?: number } = {}): Promise<ExecResult> {
    const e = await this.engine();
    return this.timed(e.exec(envId, code, opts), opts.timeoutMs);
  }
  async serialize(envId: string, names: string[]): Promise<Record<string, Canonical>> {
    return (await this.engine()).serialize(envId, names);
  }
  async plotSpecs(envId: string, object?: string): Promise<PlotSpec[]> {
    return (await this.engine()).plotSpecs(envId, object);
  }
  async custom(u: string, s: string, code: string, userCode: string): Promise<CustomResult> {
    return (await this.engine()).custom(u, s, code, userCode);
  }
  async envNames(envId: string) {
    return (await this.engine()).envNames(envId);
  }
  async preview(path: string): Promise<DataPreview> {
    return (await this.engine()).preview(path);
  }
}
