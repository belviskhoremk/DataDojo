import { useEffect, useState } from "react";
import { runner, type RuntimeStatus as RS } from "../runtimes/runner";
import type { RuntimeLanguage } from "../runtimes/protocol";

export function useRuntimeStatus(): Record<RuntimeLanguage, RS> {
  const [s, setS] = useState(runner.getStatus());
  useEffect(() => runner.subscribe(setS), []);
  return s;
}

const DOT: Record<string, string> = { off: "#9ca3af", loading: "#d97706", ready: "#16a34a", busy: "#3b6fd8", error: "#dc2626" };

export function RuntimeStatus({ language }: { language: RuntimeLanguage }) {
  const s = useRuntimeStatus()[language];
  return (
    <span className="chip min-w-0 max-w-full" role="status" aria-live="polite" title={s.message}>
      <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${s.state === "loading" || s.state === "busy" ? "animate-pulse" : ""}`} style={{ background: DOT[s.state] }} />
      <span className="truncate">
        {language === "r" ? "R" : "Python"}: {s.state === "off" ? "idle" : s.message}
      </span>
    </span>
  );
}
