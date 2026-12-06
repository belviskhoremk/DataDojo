import type { Canonical } from "../grading/canonical";

export type RuntimeLanguage = "r" | "python";

export interface TablePreview {
  columns: string[];
  dtypes: string[];
  rows: string[][];
  nrow: number;
  ncol: number;
}

export interface RunError {
  type: string;
  message: string;
  line: number | null;
}

export interface PlotLayer {
  geom: string;
  aliases: string[];
  aes: Record<string, string>;
  count?: number;
  axis?: number;
}

export interface PlotSpec {
  library: "ggplot2" | "matplotlib";
  axes: number;
  layers: PlotLayer[];
  facets: string[];
  labels: Record<string, string>;
  scales: Record<string, string>;
  coord_flip: boolean;
  error?: string;
}

export interface ExecResult {
  stdout: string;
  stderr: string;
  error: RunError | null;
  /** PNG images as data URLs. */
  images: string[];
  tables: TablePreview[];
  plotSpecs: PlotSpec[];
  durationMs: number;
  timedOut?: boolean;
}

export interface CustomResult {
  passed: boolean;
  message: string;
}

export interface DataPreview {
  table: TablePreview;
  columns: { name: string; dtype: string; missing: number }[];
}

/** What grading and the UI need from a language runtime, wherever it lives. */
export interface EngineAPI {
  readonly language: RuntimeLanguage;
  preload(packages: string[]): Promise<void>;
  loadDatasets(names: string[]): Promise<void>;
  newEnv(id: string): Promise<void>;
  dropEnv(id: string): Promise<void>;
  exec(envId: string, code: string, opts?: { images?: boolean; timeoutMs?: number }): Promise<ExecResult>;
  serialize(envId: string, names: string[]): Promise<Record<string, Canonical>>;
  plotSpecs(envId: string, object?: string): Promise<PlotSpec[]>;
  custom(userEnvId: string, solEnvId: string, code: string, userCode: string): Promise<CustomResult>;
  sql?(envId: string, query: string, tables: Record<string, string>): Promise<ExecResult>;
  envNames?(envId: string): Promise<string[]>;
}

/** Where dataset files come from: fetch in the browser, the file system in Node. */
export interface DataSource {
  manifest(): Promise<{ datasets: { name: string; files: { path: string }[] }[] }>;
  read(path: string): Promise<Uint8Array>;
}

export class TimeoutError extends Error {
  constructor(seconds: number) {
    super(`The code ran for more than ${seconds} s and was stopped. The runtime was restarted.`);
    this.name = "TimeoutError";
  }
}

/** Worker RPC envelope. */
export interface RpcRequest {
  id: number;
  method: string;
  args: unknown[];
}
export interface RpcResponse {
  id: number;
  ok: boolean;
  value?: unknown;
  error?: string;
  /** Progress messages (package loading) have no id match and kind "status". */
  kind?: "result" | "status";
}

export function emptyResult(): ExecResult {
  return { stdout: "", stderr: "", error: null, images: [], tables: [], plotSpecs: [], durationMs: 0 };
}
