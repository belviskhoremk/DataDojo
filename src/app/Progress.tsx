import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { getContent } from "../content";
import { LEVEL_COLOR, PageHeader, ProgressBar, Stat, StatStrip } from "../components/ui";
import { activeDays } from "../lib/goals";
import { useProgress } from "../lib/progress";
import { pdaTitle, r4dsTitle } from "../lib/sources";
import { moduleSummary, type MasteryLevel } from "../planner/mastery";
import { localDate, streak } from "../planner/weekly";
import { db } from "../store/db";

const DAY = 86_400_000;
const HEAT = ["#ebedf0", "#c6dbef", "#6baed6", "#2171b5", "#08306b"];

export function ProgressPage() {
  const c = getContent();
  const progress = useProgress();
  const labs = useLiveQuery(() => db.labs.toArray(), []);
  const projects = useLiveQuery(() => db.projects.toArray(), []);
  const now = Date.now();

  const perDay = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of progress?.attempts ?? []) {
      const d = localDate(a.timestamp);
      m.set(d, (m.get(d) ?? 0) + 1);
    }
    return m;
  }, [progress]);

  const weak = useMemo(() => {
    if (!progress) return [];
    const recent = progress.attempts.filter((a) => now - a.timestamp < 30 * DAY && a.kind !== "card");
    const stats = new Map<string, { n: number; fail: number }>();
    for (const a of recent)
      for (const s of a.skills) {
        const st = stats.get(s) ?? { n: 0, fail: 0 };
        st.n += 1;
        if (!a.passed || a.solutionViewed || a.hintsUsed > 0) st.fail += 1;
        stats.set(s, st);
      }
    return [...stats.entries()]
      .filter(([, v]) => v.fail > 0)
      .map(([s, v]) => ({ skill: s, rate: v.fail / v.n, ...v }))
      .sort((a, b) => b.rate - a.rate || b.fail - a.fail)
      .slice(0, 8);
  }, [progress, now]);

  if (!progress) return <div className="muted text-sm">Loading...</div>;
  const levels = progress.levels;
  const days = activeDays(progress.attempts);

  // Heatmap: last 26 weeks, Monday-first columns.
  const end = new Date(now);
  const startDay = new Date(now - 26 * 7 * DAY);
  startDay.setDate(startDay.getDate() - ((startDay.getDay() + 6) % 7));
  const cells: { date: string; n: number; col: number; row: number }[] = [];
  for (let t = startDay.getTime(), i = 0; t <= end.getTime(); t += DAY, i++) {
    const date = localDate(t);
    cells.push({ date, n: perDay.get(date) ?? 0, col: Math.floor(i / 7), row: i % 7 });
  }
  const bucket = (n: number) => (n === 0 ? 0 : n < 3 ? 1 : n < 8 ? 2 : n < 15 ? 3 : 4);

  const modScore = (mods: string[]) => {
    const ms = mods.map((m) => c.byId.module.get(m)).filter(Boolean);
    if (!ms.length) return 0;
    return ms.reduce((a, m) => a + moduleSummary(m!.skills.map((s) => s.id), levels).score, 0) / ms.length;
  };
  const itemsFor = (pred: (s: NonNullable<(typeof c.items)[number]["sources"]>) => boolean) =>
    c.items.filter((i) => i.sources && pred(i.sources));

  return (
    <div className="space-y-8">
      <PageHeader title="Progress" subtitle="Everything here is computed from your stored attempts." />
      <StatStrip cols={5}>
        <Stat label="Streak" value={`${streak(days, now)} days`} />
        <Stat label="Active days" value={days.size} />
        <Stat label="Exercises solved" value={progress.solvedItems.size} hint={`of ${c.items.length}`} />
        <Stat label="Labs completed" value={(labs ?? []).filter((l) => l.completedAt).length} hint={`of ${c.labs.length}`} />
        <Stat label="Projects done" value={(projects ?? []).filter((p) => p.status === "done").length} hint={`of ${c.projects.length}`} />
      </StatStrip>

      <section className="panel p-4" aria-labelledby="heat-h">
        <h2 id="heat-h" className="mb-3 font-semibold">
          Activity, last 26 weeks
        </h2>
        <svg
          viewBox={`0 0 ${(Math.max(...cells.map((x) => x.col)) + 1) * 14} ${7 * 14}`}
          className="w-full max-w-3xl"
          role="img"
          aria-label={`Activity heatmap: ${days.size} active days in total`}
        >
          {cells.map((cell) => (
            <rect key={cell.date} x={cell.col * 14} y={cell.row * 14} width={11} height={11} rx={2} fill={HEAT[bucket(cell.n)]}>
              <title>
                {cell.date}: {cell.n} attempts
              </title>
            </rect>
          ))}
        </svg>
        <div className="muted mt-2 flex items-center gap-1 text-xs">
          Less
          {HEAT.map((h) => (
            <span key={h} className="inline-block h-3 w-3 rounded-sm" style={{ background: h }} aria-hidden />
          ))}
          More
        </div>
      </section>

      <section className="panel overflow-x-auto p-4" aria-labelledby="mast-h">
        <h2 id="mast-h" className="mb-3 font-semibold">
          Mastery per module and language
        </h2>
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="muted text-xs">
              <th scope="col" className="py-1">Module</th>
              <th scope="col">Overall</th>
              <th scope="col">R</th>
              <th scope="col">Python</th>
              <th scope="col">SQL</th>
            </tr>
          </thead>
          <tbody>
            {c.modules.map((m) => {
              const perLang = (lang: string) => {
                const counts: Record<MasteryLevel, number> = { new: 0, learning: 0, practiced: 0, mastered: 0 };
                for (const s of m.skills) counts[progress.mastery.get(`${s.id}|${lang}`)?.level ?? "new"] += 1;
                return counts;
              };
              const overall = moduleSummary(m.skills.map((s) => s.id), levels);
              return (
                <tr key={m.id} className="border-t border-[var(--border)]">
                  <td className="py-1.5 pr-2">
                    <Link className="hover:underline" to={`/learn/${m.id}`}>
                      <span className="font-mono text-xs">{m.id}</span> {m.title}
                    </Link>
                  </td>
                  <td className="w-40 pr-4">
                    <ProgressBar value={overall.score} label={`${m.id} overall progress`} />
                  </td>
                  {["r", "python", "sql"].map((l) => (
                    <td key={l} className="pr-2">
                      <LevelStrip counts={perLang(l)} label={`${m.id} ${l}`} />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="panel p-4" aria-labelledby="weak-h">
        <h2 id="weak-h" className="mb-2 font-semibold">
          Weak spots (last 30 days)
        </h2>
        {weak.length ? (
          <ul className="space-y-1 text-sm">
            {weak.map((w) => (
              <li key={w.skill} className="flex items-center gap-3">
                <Link to={`/skill/${w.skill}`} className="w-72 truncate hover:underline">
                  {c.byId.skill.get(w.skill)?.title ?? w.skill}
                </Link>
                <span className="muted text-xs">
                  {w.fail} of {w.n} attempts needed help or failed
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted text-sm">No weak spots yet. Practise a bit and they will show here.</p>
        )}
      </section>

      <section className="panel p-4" aria-labelledby="cov-h">
        <h2 id="cov-h" className="mb-3 font-semibold">
          Coverage of the course and the books
        </h2>
        <div className="grid gap-6 lg:grid-cols-3">
          <CoverageList
            title={c.curriculum.course.title}
            rows={c.curriculum.course.lectures.map((l) => ({
              key: l.id,
              label: `${l.id} ${l.title}`,
              score: modScore(l.modules),
              items: itemsFor((s) => (s.course ?? []).some((x) => x.toLowerCase().includes(l.title.toLowerCase().slice(0, 12)))).length,
            }))}
          />
          {c.curriculum.other_courses.map((oc) => (
            <CoverageList
              key={oc.id}
              title={oc.title}
              rows={oc.lectures.map((l) => ({
                key: `${oc.id}-${l.id}`,
                label: `${l.id} ${l.title}`,
                score: modScore(l.modules),
                items: itemsFor((s) => (s.course ?? []).some((x) => x.toLowerCase().includes(l.title.toLowerCase().slice(0, 12)))).length,
              }))}
            />
          ))}
          <CoverageList
            title="R for Data Science (2e)"
            rows={c.curriculum.books.r4ds.map((ch) => ({
              key: `r${ch.n}`,
              label: `${ch.n}. ${ch.title || r4dsTitle(ch.n)}`,
              score: modScore(ch.modules),
              items: itemsFor((s) => (s.r4ds ?? []).includes(ch.n)).length,
            }))}
          />
          <CoverageList
            title="Python for Data Analysis (3e)"
            rows={c.curriculum.books.pda.map((ch) => ({
              key: `p${ch.n}`,
              label: `${ch.n}. ${ch.title || pdaTitle(ch.n)}`,
              score: modScore(ch.modules),
              items: itemsFor((s) => (s.pda ?? []).map(String).includes(String(ch.n))).length,
            }))}
          />
        </div>
      </section>
    </div>
  );
}

function LevelStrip({ counts, label }: { counts: Record<MasteryLevel, number>; label: string }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  return (
    <div
      className="flex h-3 w-28 overflow-hidden rounded"
      role="img"
      aria-label={`${label}: ${counts.mastered} mastered, ${counts.practiced} practiced, ${counts.learning} learning, ${counts.new} new`}
    >
      {(["mastered", "practiced", "learning", "new"] as MasteryLevel[]).map((l) => (
        <span key={l} style={{ width: `${(counts[l] / total) * 100}%`, background: LEVEL_COLOR[l] }} />
      ))}
    </div>
  );
}

function CoverageList({ title, rows }: { title: string; rows: { key: string; label: string; score: number; items: number }[] }) {
  return (
    <div>
      <h3 className="h-section mb-2">{title}</h3>
      <ul className="space-y-1.5 text-xs">
        {rows.map((r) => (
          <li key={r.key}>
            <div className="flex justify-between gap-2">
              <span className="truncate">{r.label}</span>
              <span className="muted shrink-0">{r.items} items</span>
            </div>
            <ProgressBar value={r.score} label={`${r.label}: ${Math.round(r.score * 100)}%`} />
          </li>
        ))}
      </ul>
    </div>
  );
}

