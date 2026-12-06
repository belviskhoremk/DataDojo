import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getContent } from "../content";
import { Markdown } from "../components/Markdown";
import { Empty, LangBadge, PageHeader, ProgressBar, TrackBadge } from "../components/ui";
import type { ProjectTool } from "../content/schemas";
import { isWebUrl, logTime, unlogTime } from "../lib/projects";
import { MakeCardButton } from "../components/MakeCard";
import { db, type ProjectProgress } from "../store/db";

/** Official install pages for the tools a pack needs. */
const TOOLS: Record<ProjectTool, { label: string; href: string; note: string }> = {
  python: { label: "Python 3.12 or later", href: "https://www.python.org/downloads/", note: "uv can install it for you" },
  uv: { label: "uv", href: "https://docs.astral.sh/uv/getting-started/installation/", note: "creates the environment from pyproject.toml" },
  r: { label: "R 4.4 or later", href: "https://cran.r-project.org/", note: "" },
  renv: { label: "renv", href: "https://rstudio.github.io/renv/", note: "restores the package versions" },
  quarto: { label: "Quarto", href: "https://quarto.org/docs/get-started/", note: "renders report.qmd" },
  docker: { label: "Docker with Compose", href: "https://docs.docker.com/get-started/get-docker/", note: "runs the database locally" },
};

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

type Save = (patch: Partial<ProjectProgress> | ((cur: ProjectProgress) => Partial<ProjectProgress>)) => Promise<unknown>;

/** Marks a project as started the first time anything is recorded on it. */
const started = (x: ProjectProgress): Partial<ProjectProgress> => ({ status: x.status === "not_started" ? "in_progress" : x.status, startedAt: x.startedAt ?? Date.now() });

function emptyProject(projectId: string): ProjectProgress {
  return { projectId, status: "not_started", milestones: {}, links: {}, rubric: {}, notes: "", hours: 0 };
}

export function ProjectsPage() {
  const c = getContent();
  const state = useLiveQuery(() => db.projects.toArray(), []);
  const byId = new Map((state ?? []).map((p) => [p.projectId, p]));
  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects"
        subtitle="Full-size work on your machine: download a ready-made folder with a brief, a data download script, a Quarto report, tests and a rubric. Work in Positron or VS Code, push to GitHub, then log it here."
      />
      <div className="grid gap-4 md:grid-cols-2">
        {c.projects.map((p) => {
          const st = byId.get(p.id);
          const done = p.milestones.filter((m) => st?.milestones[m.id]).length;
          return (
            <Link key={p.id} to={`/projects/${p.id}`} className="panel block space-y-2 p-4 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow)]">
              <div className="flex flex-wrap gap-1">
                <LangBadge lang={p.language} />
                {p.tracks.map((t) => (
                  <TrackBadge key={t} id={t} />
                ))}
                <span className="chip">{p.estimated_hours} h</span>
                {st && st.status !== "not_started" && <span className="chip">{st.status.replace("_", " ")}</span>}
              </div>
              <h2 className="font-semibold">{p.title}</h2>
              <p className="muted line-clamp-2 text-sm">{p.summary}</p>
              <ProgressBar value={done / p.milestones.length} label={`${p.title} milestones`} />
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export function ProjectPage() {
  const { id } = useParams();
  const c = getContent();
  const p = c.projects.find((x) => x.id === id);
  const st = useLiveQuery(() => db.projects.get(id ?? ""), [id]);
  if (!p) return <Empty>Unknown project.</Empty>;
  const cur = st ?? emptyProject(p.id);
  // Read the stored record inside the transaction, so quick successive changes build on each other
  // instead of on the last render's copy.
  const save: Save = (patch) =>
    db.transaction("rw", db.projects, async () => {
      const now = (await db.projects.get(p.id)) ?? emptyProject(p.id);
      await db.projects.put({ ...now, ...(typeof patch === "function" ? patch(now) : patch) });
    });
  const uc = c.usecases.find((u) => u.id === p.usecase);
  const allDone = p.milestones.every((m) => cur.milestones[m.id]);
  const repoOk = isWebUrl((cur.links.repo ?? "").trim());
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title={p.title}
        subtitle={
          <span className="flex flex-wrap gap-1">
            <LangBadge lang={p.language} />
            {p.tracks.map((t) => (
              <TrackBadge key={t} id={t} />
            ))}
            <span className="chip">{p.estimated_hours} hours</span>
            {uc && <span className="chip">{uc.title}</span>}
          </span>
        }
        actions={
          <a
            className="btn btn-primary"
            href={`${import.meta.env.BASE_URL}packs/${p.id}.zip`}
            download
            data-testid="download-pack"
            onClick={() => save((x) => ({ downloadedAt: Date.now(), ...started(x) }))}
          >
            Download project pack
          </a>
        }
      />
      <section className="panel space-y-3 p-4">
        <Markdown text={p.summary} />
        {uc && (
          <div className="text-sm">
            <strong>Stakeholder:</strong> {uc.stakeholder}. <strong>Decision:</strong> {uc.decision}
          </div>
        )}
        <div>
          <h2 className="h-section mb-1">Deliverables</h2>
          <ul className="list-disc pl-5 text-sm">
            {p.deliverables.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="h-section mb-1">What you need</h2>
          <ul className="space-y-0.5 text-sm" data-testid="requirements">
            {p.requires.map((t) => (
              <li key={t}>
                <a className="underline underline-offset-2" href={TOOLS[t].href} target="_blank" rel="noreferrer">
                  {TOOLS[t].label}
                </a>
                {TOOLS[t].note && <span className="muted">: {TOOLS[t].note}</span>}
              </li>
            ))}
          </ul>
        </div>
        <p className="muted text-xs">
          The pack contains a README brief, a script that downloads the full data from the official source, a {p.language === "python" ? "uv project (pyproject.toml)" : "renv setup"}, a Quarto
          report skeleton, a suggested layout and acceptance tests. Run the tests as you go: they check outputs and invariants, not your exact code.
        </p>
      </section>

      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">Milestones</h2>
        <ol className="space-y-2">
          {p.milestones.map((m) => (
            <li key={m.id} className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={!!cur.milestones[m.id]}
                aria-label={`Milestone done: ${m.title}`}
                onChange={() => save((x) => ({ milestones: { ...x.milestones, [m.id]: x.milestones[m.id] ? undefined : Date.now() }, ...started(x) }))}
              />
              <div>
                <div className="font-medium">{m.title}</div>
                <div className="muted">{m.description}</div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <ProjectCards project={p} />

      <TimeLog cur={cur} save={save} />

      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">Self review against the rubric</h2>
        <div className="space-y-3">
          {p.rubric.map((r) => (
            <fieldset key={r.criterion} className="text-sm">
              <legend className="font-medium">{r.criterion}</legend>
              <div className="muted text-xs">Excellent: {r.excellent}</div>
              <div className="muted text-xs">Adequate: {r.adequate}</div>
              <div className="mt-1 flex gap-3">
                {(["excellent", "adequate", "needs_work"] as const).map((lvl) => (
                  <label key={lvl} className="flex items-center gap-1">
                    <input type="radio" name={r.criterion} checked={cur.rubric[r.criterion] === lvl} onChange={() => save((x) => ({ rubric: { ...x.rubric, [r.criterion]: lvl } }))} />
                    {lvl.replace("_", " ")}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      </section>

      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">Links for the portfolio</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {(["repo", "report", "writeup"] as const).map((k) => {
            const v = cur.links[k] ?? "";
            const bad = v.trim() !== "" && !isWebUrl(v.trim());
            return (
              <label key={k} className="text-sm">
                {k === "repo" ? "Repository" : k === "report" ? "Published report" : "Write-up"}
                <input
                  type="url"
                  className="input mt-1"
                  placeholder="https://"
                  value={v}
                  aria-invalid={bad}
                  onChange={(e) => {
                    const v = e.target.value;
                    save((x) => ({ links: { ...x.links, [k]: v } }));
                  }}
                />
                {bad && <span className="mt-1 block text-xs text-[var(--bad)]">Use a full address starting with https://</span>}
              </label>
            );
          })}
        </div>
        <label className="block text-sm">
          Notes
          <textarea className="input mt-1" rows={3} value={cur.notes} onChange={(e) => save({ notes: e.target.value })} />
        </label>
        <button
          className="btn btn-primary"
          disabled={!allDone || !repoOk || cur.status === "done"}
          onClick={() => save({ status: "done", completedAt: Date.now() })}
          data-testid="finish-project"
        >
          {cur.status === "done" ? "In the portfolio" : "Finish and add to portfolio"}
        </button>
        {cur.status !== "done" && (!allDone || !repoOk) && (
          <p className="muted text-xs">{!allDone ? "Tick every milestone first." : "Add the repository link to finish."}</p>
        )}
      </section>
    </div>
  );
}

/** Takeaways from project work, kept as cards so they come back for review. */
function ProjectCards({ project }: { project: { id: string; title: string; modules: string[]; skills: string[]; tracks: string[] } }) {
  const n = useLiveQuery(() => db.myCards.filter((k) => k.source?.kind === "project" && k.source.id === project.id).count(), [project.id]);
  return (
    <section className="panel space-y-3 p-4" aria-labelledby="takeaways-h">
      <h2 id="takeaways-h" className="font-semibold">
        What you learned
      </h2>
      <p className="muted text-sm">
        After each milestone, write one card about something you had to figure out: a bug, a decision, a function you looked up. Projects
        are where most learning happens, and cards bring it back before you forget it.
        {n ? ` You have ${n} card${n === 1 ? "" : "s"} from this project.` : ""}
      </p>
      <MakeCardButton
        label="Add a takeaway card"
        draft={{
          front: `Project "${project.title}": `,
          back: "",
          module: project.modules[0],
          skills: project.skills,
          tracks: project.tracks,
          source: { kind: "project", id: project.id, title: project.title },
        }}
      />
    </section>
  );
}

function TimeLog({ cur, save }: { cur: ProjectProgress; save: Save }) {
  const [date, setDate] = useState(today);
  const [hours, setHours] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const log = cur.log ?? [];
  const earlier = Math.round((cur.hours - log.reduce((s, e) => s + e.hours, 0)) * 10) / 10;
  const add = () => {
    try {
      const entry = { date, hours: Number(hours), note };
      logTime(cur, entry); // validates before anything is written
      save((x) => ({ ...logTime(x, entry), ...started(x) }));
      setHours("");
      setNote("");
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <section className="panel space-y-3 p-4" aria-labelledby="log-h">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="log-h" className="font-semibold">
          Time log
        </h2>
        <span className="num muted text-sm">{cur.hours} h in total</span>
      </div>
      <p className="muted text-xs">Log each work session. Hours count toward the week they happened in, on Today and in the weekly review.</p>
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <label className="flex flex-col">
          Date
          <input type="date" className="input mt-1 w-auto" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="flex flex-col">
          Hours
          <input type="number" min={0.25} max={24} step={0.25} className="input mt-1 w-24" value={hours} onChange={(e) => setHours(e.target.value)} />
        </label>
        <label className="flex min-w-48 flex-1 flex-col">
          What you did
          <input className="input mt-1" value={note} placeholder="Cleaned the station data" onChange={(e) => setNote(e.target.value)} />
        </label>
        <button className="btn" onClick={add} disabled={!date || !hours}>
          Log time
        </button>
      </div>
      {error && (
        <p className="text-xs text-[var(--bad)]" role="alert">
          {error}
        </p>
      )}
      {(log.length > 0 || earlier > 0) && (
        <ol className="divide-y divide-[var(--border)] border-t border-[var(--border)] text-sm">
          {[...log.entries()].reverse().map(([i, e]) => (
            <li key={`${e.date}-${i}`} className="flex items-baseline gap-3 py-1.5">
              <span className="num muted w-24 text-xs">{e.date}</span>
              <span className="num w-12">{e.hours} h</span>
              <span className="min-w-0 flex-1 truncate">{e.note}</span>
              <button className="btn btn-ghost px-1 text-xs" aria-label={`Remove ${e.hours} h on ${e.date}`} onClick={() => save((x) => unlogTime(x, i))}>
                ✕
              </button>
            </li>
          ))}
          {earlier > 0 && (
            <li className="muted flex gap-3 py-1.5 text-xs">
              <span className="w-24">Before the log</span>
              <span className="num">{earlier} h</span>
            </li>
          )}
        </ol>
      )}
    </section>
  );
}
