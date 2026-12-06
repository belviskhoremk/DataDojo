import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Link } from "react-router-dom";
import { getContent } from "../content";
import { Empty, LangBadge, PageHeader, Stat, StatStrip, TrackBadge } from "../components/ui";
import { isWebUrl, portfolioMarkdown, projectHoursSince } from "../lib/projects";
import { db } from "../store/db";

/** The internship track's milestone: six finished portfolio projects. */
const TARGET = 6;
const LINK_LABEL = { repo: "Repository", report: "Report", writeup: "Write-up" } as const;
const RUBRIC_LABEL = { excellent: "excellent", adequate: "adequate", needs_work: "needs work" } as const;

export function PortfolioPage() {
  const c = getContent();
  const state = useLiveQuery(() => db.projects.toArray(), []) ?? [];
  const [copied, setCopied] = useState(false);
  const skillTitle = (id: string) => c.byId.skill.get(id)?.title ?? id;

  const byId = new Map(c.projects.map((p) => [p.id, p]));
  const done = state
    .filter((s) => s.status === "done" && byId.has(s.projectId))
    .map((s) => ({ s, p: byId.get(s.projectId)! }))
    .sort((a, b) => (b.s.completedAt ?? 0) - (a.s.completedAt ?? 0));
  const open = state.filter((s) => s.status === "in_progress" && byId.has(s.projectId)).map((s) => ({ s, p: byId.get(s.projectId)! }));

  const coveredTracks = new Set(done.flatMap((x) => x.p.tracks));
  const coveredSkills = new Set(done.flatMap((x) => x.p.skills));
  const missingTracks = c.curriculum.tracks.filter((t) => !coveredTracks.has(t.id));
  const suggestions = c.projects
    .filter((p) => !state.some((s) => s.projectId === p.id && s.status !== "not_started"))
    .map((p) => ({
      p,
      newTracks: p.tracks.filter((t) => !coveredTracks.has(t)),
      gain: p.tracks.filter((t) => !coveredTracks.has(t)).length * 3 + p.skills.filter((s) => !coveredSkills.has(s)).length,
    }))
    .sort((a, b) => b.gain - a.gain)
    .slice(0, 3);

  const totalHours = Math.round(state.reduce((a, s) => a + s.hours, 0) * 10) / 10;
  const monthHours = projectHoursSince(state, Date.now() - 30 * 86_400_000);

  const markdown = portfolioMarkdown(
    done.map(({ s, p }) => ({ project: p, state: s, skills: p.skills.map(skillTitle) })),
    Object.fromEntries(c.curriculum.tracks.map((t) => [t.id, t.title])),
  );

  const copy = async () => {
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "portfolio.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Portfolio" subtitle="Finished projects with their links, for applications, a CV or a GitHub profile. Finish a project on its page and it appears here." />

      <StatStrip>
        <Stat
          label="Finished"
          value={`${done.length} of ${TARGET}`}
          hint={done.length >= TARGET ? "Internship target reached" : `${TARGET - done.length} more for the internship target`}
        />
        <Stat label="In progress" value={open.length} hint={open.length > 2 ? "Finishing one beats starting another" : "Projects you have started"} />
        <Stat label="Hours logged" value={totalHours} hint={`${monthHours} in the last 30 days`} />
        <Stat label="Tracks covered" value={`${coveredTracks.size} of ${c.curriculum.tracks.length}`} hint="By finished projects" />
      </StatStrip>

      <div className="flex gap-1" role="img" aria-label={`${done.length} of ${TARGET} portfolio projects finished`}>
        {Array.from({ length: Math.max(TARGET, done.length) }, (_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i < done.length ? "bg-[var(--text)]" : i < done.length + open.length ? "bg-[var(--border-strong)]" : "bg-[var(--panel-2)]"}`} />
        ))}
      </div>

      {open.length > 0 && (
        <section className="space-y-2" aria-labelledby="open-h">
          <h2 id="open-h" className="h-section">
            In progress
          </h2>
          <ul className="panel divide-y divide-[var(--border)]">
            {open.map(({ s, p }) => {
              const next = p.milestones.find((m) => !s.milestones[m.id]);
              const n = p.milestones.filter((m) => s.milestones[m.id]).length;
              return (
                <li key={p.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3 text-sm">
                  <Link to={`/projects/${p.id}`} className="font-medium underline-offset-2 hover:underline">
                    {p.title}
                  </Link>
                  <span className="muted num text-xs">
                    {n} of {p.milestones.length} milestones, {s.hours} h
                  </span>
                  {next && <span className="muted ml-auto text-xs">Next: {next.title}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="space-y-2" aria-labelledby="done-h">
        <h2 id="done-h" className="h-section">
          Finished
        </h2>
        {done.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {done.map(({ s, p }) => {
              const ratings = Object.values(s.rubric);
              const counts = (["excellent", "adequate", "needs_work"] as const).map((k) => [k, ratings.filter((r) => r === k).length] as const).filter(([, n]) => n > 0);
              return (
                <article key={p.id} className="panel flex flex-col gap-3 p-4" data-testid={`portfolio-${p.id}`}>
                  <div className="flex flex-wrap items-center gap-1">
                    <LangBadge lang={p.language} />
                    {p.tracks.map((t) => (
                      <TrackBadge key={t} id={t} />
                    ))}
                    {s.completedAt && (
                      <span className="muted num ml-auto text-xs">{new Date(s.completedAt).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</span>
                    )}
                  </div>
                  <h3 className="font-semibold">
                    <Link to={`/projects/${p.id}`} className="underline-offset-2 hover:underline">
                      {p.title}
                    </Link>
                  </h3>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {(["repo", "report", "writeup"] as const).map((k) => {
                      const url = s.links[k]?.trim();
                      return url && isWebUrl(url) ? (
                        <a key={k} className="underline underline-offset-2" href={url} target="_blank" rel="noreferrer">
                          {LINK_LABEL[k]}
                        </a>
                      ) : null;
                    })}
                  </div>
                  <p className="muted text-xs leading-relaxed">{p.skills.map(skillTitle).join(", ")}</p>
                  <div className="muted num mt-auto flex flex-wrap gap-x-4 border-t border-[var(--border)] pt-2 text-xs">
                    <span>{s.hours} h</span>
                    {counts.length > 0 ? (
                      <span>Self-review: {counts.map(([k, n]) => `${n} ${RUBRIC_LABEL[k]}`).join(", ")}</span>
                    ) : (
                      <Link to={`/projects/${p.id}`} className="underline underline-offset-2">
                        Rate it against the rubric
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <Empty>
            No finished projects yet. Tick every milestone on a project page, add the repository link, then press "Finish and add to portfolio".{" "}
            <Link className="underline underline-offset-2" to="/projects">
              Browse projects
            </Link>
          </Empty>
        )}
      </section>

      <section className="panel space-y-3 p-4" aria-labelledby="gaps-h">
        <h2 id="gaps-h" className="font-semibold">
          What to do next
        </h2>
        {missingTracks.length > 0 && (
          <p className="text-sm">
            No finished project yet for {missingTracks.length > 1 ? "tracks" : "track"} {missingTracks.map((t) => `${t.id} (${t.title})`).join(", ")}.
          </p>
        )}
        {suggestions.length ? (
          <ul className="space-y-1.5 text-sm">
            {suggestions.map(({ p, newTracks }) => (
              <li key={p.id} className="flex flex-wrap items-baseline gap-x-2">
                <Link className="underline underline-offset-2" to={`/projects/${p.id}`}>
                  {p.title}
                </Link>
                <span className="muted text-xs">
                  {p.estimated_hours} h{newTracks.length ? `, adds track ${newTracks.join(", ")}` : ", deepens tracks you have"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted text-sm">You have started every project in the catalogue.</p>
        )}
      </section>

      {done.length > 0 && (
        <section className="panel space-y-3 p-4" aria-labelledby="export-h">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="export-h" className="font-semibold">
              Export as Markdown
            </h2>
            <div className="flex gap-2">
              <button className="btn" onClick={copy}>
                {copied ? "Copied" : "Copy"}
              </button>
              <button className="btn" onClick={download}>
                Download portfolio.md
              </button>
            </div>
          </div>
          <p className="muted text-xs">Paste it into a GitHub profile README, a personal site or an application form.</p>
          <pre className="max-h-72 overflow-auto rounded-md bg-[var(--panel-2)] p-3 text-xs whitespace-pre-wrap" data-testid="portfolio-md">
            {markdown}
          </pre>
        </section>
      )}
    </div>
  );
}
