import type { ReactNode } from "react";
import type { MasteryLevel } from "../planner/mastery";

export const LANG_LABEL: Record<string, string> = { r: "R", python: "Python", sql: "SQL", both: "R + Python", cypher: "Cypher", mongo: "MongoDB", redis: "Redis" };
const LANG_CLASS: Record<string, string> = {
  r: "bg-[color-mix(in_srgb,var(--color-lang-r)_14%,transparent)] text-[var(--color-lang-r)] border-[color-mix(in_srgb,var(--color-lang-r)_40%,transparent)]",
  python:
    "bg-[color-mix(in_srgb,var(--color-lang-python)_14%,transparent)] text-[var(--color-lang-python)] border-[color-mix(in_srgb,var(--color-lang-python)_40%,transparent)]",
  sql: "bg-[color-mix(in_srgb,var(--color-lang-sql)_14%,transparent)] text-[var(--color-lang-sql)] border-[color-mix(in_srgb,var(--color-lang-sql)_40%,transparent)]",
  both: "",
};
// Query languages of the databases track share the SQL colour.
LANG_CLASS.cypher = LANG_CLASS.mongo = LANG_CLASS.redis = LANG_CLASS.sql;

export function LangBadge({ lang }: { lang: string }) {
  return <span className={`chip font-semibold ${LANG_CLASS[lang] ?? ""}`}>{LANG_LABEL[lang] ?? lang}</span>;
}

/** Database sandboxes share the SQL colour. */
export function SandboxBadge({ label }: { label: string }) {
  return <span className={`chip font-semibold ${LANG_CLASS.sql}`}>{label}</span>;
}

export const LEVEL_LABEL: Record<MasteryLevel, string> = { new: "New", learning: "Learning", practiced: "Practiced", mastered: "Mastered" };
/** Sequential palette (light to dark), readable without relying on hue alone. */
export const LEVEL_COLOR: Record<MasteryLevel, string> = { new: "#d4d4cf", learning: "#9ec5e8", practiced: "#4f8fd1", mastered: "#1f4e8c" };

export function LevelBadge({ level }: { level: MasteryLevel }) {
  return (
    <span className="chip" title={`Mastery: ${LEVEL_LABEL[level]}`}>
      <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: LEVEL_COLOR[level] }} />
      {LEVEL_LABEL[level]}
    </span>
  );
}

export function TrackBadge({ id }: { id: string }) {
  return (
    <span className="chip" title={`Goal track ${id}`}>
      Track {id}
    </span>
  );
}

export function Difficulty({ n }: { n: number }) {
  return (
    <span className="chip" title={`Difficulty ${n} of 5`} aria-label={`Difficulty ${n} of 5`}>
      {"●".repeat(n)}
      <span className="opacity-30">{"●".repeat(5 - n)}</span>
    </span>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="display text-[2rem] leading-[1.1] font-bold md:text-[2.4rem]">{title}</h1>
        {subtitle && <p className="muted mt-2 max-w-[70ch] text-[0.95rem]">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </header>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className="h-2 w-full rounded-full bg-[var(--panel-2)]">
      <div className="h-2 rounded-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="panel muted p-6 text-center text-sm">{children}</div>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-sm text-[var(--muted)]">{label}</div>
      <div className="display num mt-1 text-[2rem] leading-none font-semibold">{value}</div>
      {hint && <div className="muted mt-2 text-xs">{hint}</div>}
    </div>
  );
}

/** A row of figures in one panel, divided by rules rather than boxed one by one. */
export function StatStrip({ children, cols = 4 }: { children: ReactNode; cols?: 4 | 5 }) {
  return (
    <div className={`panel grid grid-cols-2 gap-x-6 gap-y-6 p-5 ${cols === 5 ? "lg:grid-cols-5" : "md:grid-cols-4"} md:gap-x-0 md:divide-x md:divide-[var(--border)] md:p-6 [&>*]:md:px-6 [&>*:first-child]:md:pl-0 [&>*:last-child]:md:pr-0`}>
      {children}
    </div>
  );
}

export function BeyondBadge() {
  return (
    <span className="chip" title="This goes beyond the course Programming with R and Python">
      Beyond the course
    </span>
  );
}
