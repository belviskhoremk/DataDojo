import type { Project } from "../content/schemas";
import type { ProjectProgress } from "../store/db";

export type TimeEntry = NonNullable<ProjectProgress["log"]>[number];

/** Local date YYYY-MM-DD. */
const ymd = (ts: number) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Hours logged on or after the local date of `since` (for example the start of the week), across projects. */
export function projectHoursSince(projects: ProjectProgress[], since: number): number {
  const from = ymd(since);
  const h = projects.flatMap((p) => p.log ?? []).filter((e) => e.date >= from).reduce((s, e) => s + e.hours, 0);
  return Math.round(h * 10) / 10;
}

/** Appends a work session and keeps the total in step. Rejects non-positive or implausible hours. */
export function logTime(cur: ProjectProgress, entry: TimeEntry): Pick<ProjectProgress, "log" | "hours"> {
  if (!(entry.hours > 0 && entry.hours <= 24)) throw new Error("Hours must be between 0 and 24.");
  const log = [...(cur.log ?? []), { ...entry, note: entry.note.trim() }].sort((a, b) => a.date.localeCompare(b.date));
  return { log, hours: Math.round((cur.hours + entry.hours) * 10) / 10 };
}

/** Removes one logged session (by index in the stored log) and subtracts its hours. */
export function unlogTime(cur: ProjectProgress, index: number): Pick<ProjectProgress, "log" | "hours"> {
  const log = [...(cur.log ?? [])];
  const [gone] = log.splice(index, 1);
  return { log, hours: Math.max(0, Math.round((cur.hours - (gone?.hours ?? 0)) * 10) / 10) };
}

/** Accepts only absolute http(s) URLs, so portfolio links open where they should. */
export function isWebUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export interface PortfolioEntry {
  project: Pick<Project, "title" | "summary" | "language" | "tracks">;
  state: Pick<ProjectProgress, "links" | "hours" | "completedAt">;
  skills: string[];
}

const LANG: Record<string, string> = { r: "R", python: "Python", sql: "SQL" };

/** A Markdown portfolio for a CV, a GitHub profile README or a website. */
export function portfolioMarkdown(entries: PortfolioEntry[], trackTitles: Record<string, string>): string {
  const out = ["# Data science portfolio", ""];
  for (const { project: p, state: s, skills } of entries) {
    out.push(`## ${p.title}`, "");
    out.push(p.summary.trim().split(/\n\s*\n/)[0].replace(/\s+/g, " "), "");
    const links = (
      [
        ["Repository", s.links.repo],
        ["Report", s.links.report],
        ["Write-up", s.links.writeup],
      ] as const
    )
      .filter(([, url]) => url && isWebUrl(url.trim()))
      .map(([label, url]) => `[${label}](${url!.trim()})`);
    if (links.length) out.push(links.join(" | "), "");
    const meta = [
      LANG[p.language] ?? p.language,
      s.hours ? `${s.hours} hours` : "",
      s.completedAt ? new Date(s.completedAt).toISOString().slice(0, 7) : "",
      p.tracks.map((t) => trackTitles[t] ?? t).join(", "),
    ].filter(Boolean);
    out.push(`*${meta.join(". ")}.*`, "");
    if (skills.length) out.push(`Skills: ${skills.join(", ")}.`, "");
  }
  return `${out.join("\n").trimEnd()}\n`;
}
