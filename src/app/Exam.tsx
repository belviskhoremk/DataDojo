import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getContent } from "../content";
import type { ItemT } from "../content/parse";
import { ExerciseView } from "../components/ExerciseView";
import { Empty, PageHeader } from "../components/ui";
import { mulberry32 } from "../planner/rng";

type Topic = "course" | "sql" | "pandas" | "statistics" | "ml" | "mixed_interview";

const COURSE_MODULES = ["F2", "F3", "F4", "F5", "D1", "D2", "D3", "D4", "D5", "D6", "V1", "V2"];

const TOPICS: Record<Topic, { label: string; filter: (i: ItemT) => boolean }> = {
  course: { label: "Course modules only (Programming with R and Python)", filter: (i) => COURSE_MODULES.includes(i.module) },
  sql: { label: "Interview: SQL", filter: (i) => i.type === "sql" || i.module === "D10" },
  pandas: { label: "Interview: pandas under time pressure", filter: (i) => i.language === "python" && i.module.startsWith("D") },
  statistics: { label: "Interview: statistics", filter: (i) => ["S1", "S2", "S3", "S4", "T2", "T3"].includes(i.module) },
  ml: { label: "Interview: machine learning", filter: (i) => ["S5", "S6"].includes(i.module) },
  mixed_interview: { label: "Interview: mixed (items tagged for interviews)", filter: (i) => i.interview || i.module === "T8" },
};

export function ExamPage() {
  const c = getContent();
  const [topic, setTopic] = useState<Topic>("course");
  const [count, setCount] = useState(8);
  const [minutes, setMinutes] = useState(30);
  const [exam, setExam] = useState<{ id: string; items: ItemT[]; endsAt: number } | null>(null);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [now, setNow] = useState(Date.now());
  const pool = useMemo(() => c.items.filter((i) => i.type !== "explain" && TOPICS[topic].filter(i)), [c.items, topic]);

  useEffect(() => {
    if (!exam) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [exam]);

  const start = () => {
    const rng = mulberry32(Date.now() & 0xffffffff);
    const shuffled = [...pool].sort(() => rng() - 0.5).slice(0, count);
    setExam({ id: `exam_${Date.now().toString(36)}`, items: shuffled, endsAt: Date.now() + minutes * 60_000 });
    setIndex(0);
    setResults({});
  };

  if (!exam) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <PageHeader title="Exam and interview mode" subtitle="Timed mixed sets without hints. Results count toward your schedule like any attempt." />
        <section className="panel space-y-4 p-4">
          <fieldset className="space-y-1 text-sm">
            <legend className="mb-1 font-medium">Set</legend>
            {(Object.keys(TOPICS) as Topic[]).map((t) => (
              <label key={t} className="flex items-center gap-2">
                <input type="radio" name="topic" checked={topic === t} onChange={() => setTopic(t)} />
                {TOPICS[t].label} <span className="muted">({c.items.filter((i) => i.type !== "explain" && TOPICS[t].filter(i)).length} items)</span>
              </label>
            ))}
          </fieldset>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label>
              Questions
              <input type="number" min={1} max={40} className="input mt-1" value={count} onChange={(e) => setCount(Number(e.target.value))} />
            </label>
            <label>
              Minutes
              <input type="number" min={5} max={180} className="input mt-1" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
            </label>
          </div>
          <button className="btn btn-primary" onClick={start} disabled={!pool.length}>
            Start
          </button>
        </section>
      </div>
    );
  }

  const left = Math.max(0, exam.endsAt - now);
  const over = left === 0 || index >= exam.items.length;
  if (over) {
    const solved = Object.values(results).filter(Boolean).length;
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <PageHeader title="Results" subtitle={`${solved} of ${exam.items.length} solved${left === 0 ? " (time ran out)" : ""}.`} />
        <ul className="panel divide-y divide-[var(--border)]">
          {exam.items.map((i) => (
            <li key={i.id} className="flex items-center gap-2 p-2 text-sm">
              <span className={results[i.id] ? "text-[var(--ok)]" : "text-[var(--bad)]"}>{results[i.id] ? "✓" : "✗"}</span>
              <Link to={`/exercise/${i.id}`} className="flex-1 hover:underline">
                {i.title}
              </Link>
              <span className="muted text-xs">{i.module}</span>
            </li>
          ))}
        </ul>
        <button className="btn" onClick={() => setExam(null)}>
          New set
        </button>
      </div>
    );
  }
  const item = exam.items[index];
  const mm = Math.floor(left / 60000);
  const ss = Math.floor((left % 60000) / 1000);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-sm">
          Question {index + 1} of {exam.items.length}
        </span>
        <span className={`font-mono text-lg ${left < 60_000 ? "text-[var(--bad)]" : ""}`} role="timer" aria-live="off">
          {mm}:{String(ss).padStart(2, "0")}
        </span>
        <button className="btn" onClick={() => setIndex((i) => i + 1)}>
          {item.id in results ? "Next" : "Skip"}
        </button>
      </div>
      {item ? (
        <ExerciseView key={item.id} item={item} mode="exam" examId={exam.id} onFinished={(f) => setResults((r) => ({ ...r, [item.id]: f.passed }))} />
      ) : (
        <Empty>No item.</Empty>
      )}
    </div>
  );
}
