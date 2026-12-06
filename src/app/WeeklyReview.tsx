import { useEffect, useState } from "react";
import { getContent } from "../content";
import { TrackBadge } from "../components/ui";
import { useSettingsOrDefault } from "../lib/progress";
import { buildReview } from "../lib/review";
import type { ReviewSuggestion } from "../planner/review";
import { weekStart } from "../planner/weekly";
import { db, saveSettings, type WeeklyReview } from "../store/db";

const fmtDay = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
  });

/** Three questions, then suggestions computed from the week; the learner picks what to apply. */
export function WeeklyReviewForm({ existing }: { existing?: WeeklyReview }) {
  const c = getContent();
  const settings = useSettingsOrDefault();
  const [wentWell, setWentWell] = useState(existing?.wentWell ?? "");
  const [wasHard, setWasHard] = useState(existing?.wasHard ?? "");
  const [focus, setFocus] = useState(existing?.focus ?? "");
  const [data, setData] = useState<{
    plannedWeek: string;
    suggestion: ReviewSuggestion;
  } | null>(null);
  const [mods, setMods] = useState<string[]>(existing?.focusModules ?? []);
  const [weights, setWeights] = useState<Set<string>>(new Set());
  const [useDrill, setUseDrill] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    if (!existing) return;
    setWentWell(existing.wentWell);
    setWasHard(existing.wasHard);
    setFocus(existing.focus);
    setMods(existing.focusModules);
  }, [existing]);

  useEffect(() => {
    buildReview().then((d) => {
      setData(d);
      // Suggestions start ticked, unless this week's review was already saved with its own choices.
      if (!existing) setMods(d.suggestion.focus.map((f) => f.module));
      setWeights(new Set(d.suggestion.weights.map((w) => w.track)));
      setUseDrill(!!d.suggestion.drillTarget);
    });
    // The suggestion is computed once per visit; it reads the store directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const s = data?.suggestion;
  const reasonOf = (m: string) => s?.focus.find((f) => f.module === m)?.reason;
  const toggleMod = (m: string) => setMods((x) => (x.includes(m) ? x.filter((y) => y !== m) : [...x, m]));

  const save = async () => {
    const applied: WeeklyReview["applied"] = {};
    const patch: Parameters<typeof saveSettings>[0] = { focusModules: mods };
    const chosen = s?.weights.filter((w) => weights.has(w.track)) ?? [];
    if (chosen.length) {
      const tw = { ...settings.trackWeights };
      for (const w of chosen) tw[w.track] = w.to;
      patch.trackWeights = tw;
      applied.trackWeights = Object.fromEntries(chosen.map((w) => [w.track, w.to]));
    }
    if (useDrill && s?.drillTarget) {
      patch.weeklyTargets = {
        ...settings.weeklyTargets,
        drill_minutes: s.drillTarget.to,
      };
      applied.drillMinutes = s.drillTarget.to;
    }
    await db.weeklyReviews.put({
      weekStart: weekStart(Date.now()),
      wentWell,
      wasHard,
      focus,
      focusModules: mods,
      createdAt: Date.now(),
      applied,
    });
    await saveSettings(patch);
    const parts = [mods.length ? `focus on ${mods.join(", ")}` : "no focus modules"];
    if (chosen.length) parts.push(`${chosen.length} track weight${chosen.length > 1 ? "s" : ""} changed`);
    if (applied.drillMinutes) parts.push(`drill target ${applied.drillMinutes} minutes`);
    setSaved(`Saved: ${parts.join(", ")}. Daily plans use this from now on.`);
  };

  return (
    <section className="panel space-y-5 p-5" aria-labelledby="review-h">
      <div>
        <h2 id="review-h" className="font-semibold">
          Weekly review
        </h2>
        {s ? (
          <p className="muted num mt-1 text-sm">
            Last 7 days: {s.week.attempts} exercise
            {s.week.attempts === 1 ? "" : "s"}
            {s.week.passRate !== null && `, ${Math.round(s.week.passRate * 100)}% solved without help`}, {s.week.drillDone} of {s.week.drillTarget} drill minutes
            {s.week.projectHours > 0 && `, ${s.week.projectHours} project hours`}.
          </p>
        ) : (
          <p className="muted mt-1 text-sm">Reading your week...</p>
        )}
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <label className="block text-sm">
          What went well?
          <textarea className="input mt-1" rows={3} value={wentWell} onChange={(e) => setWentWell(e.target.value)} />
        </label>
        <label className="block text-sm">
          What was hard?
          <textarea className="input mt-1" rows={3} value={wasHard} onChange={(e) => setWasHard(e.target.value)} />
        </label>
        <label className="block text-sm">
          What is your focus next?
          <textarea className="input mt-1" rows={3} value={focus} onChange={(e) => setFocus(e.target.value)} />
        </label>
      </div>

      {s && data && (
        <div className="space-y-4 border-t border-[var(--border)] pt-4">
          <h3 className="text-sm font-semibold">Adjustments for the week of {fmtDay(data.plannedWeek)}</h3>

          <fieldset className="space-y-1.5">
            <legend className="muted mb-1 text-xs">Focus modules, weighted up in daily plans</legend>
            {[...new Set([...s.focus.map((f) => f.module), ...mods])].map((m) => (
              <label key={m} className="flex items-baseline gap-2 text-sm">
                <input type="checkbox" checked={mods.includes(m)} onChange={() => toggleMod(m)} />
                <span>
                  <span className="font-medium">
                    {m} {c.byId.module.get(m)?.title}
                  </span>
                  {reasonOf(m) && <span className="muted">: {reasonOf(m)}</span>}
                </span>
              </label>
            ))}
            {!s.focus.length && !mods.length && <p className="muted text-sm">No exam, course week or weak spot stands out. Add a module if you want one.</p>}
            <select className="input mt-1 w-auto text-sm" value="" onChange={(e) => e.target.value && toggleMod(e.target.value)} aria-label="Add a focus module">
              <option value="">Add a module...</option>
              {c.modules
                .filter((m) => !mods.includes(m.id))
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} {m.title}
                  </option>
                ))}
            </select>
          </fieldset>

          {s.weights.length > 0 && (
            <fieldset className="space-y-1.5">
              <legend className="muted mb-1 text-xs">Goal track weights</legend>
              {s.weights.map((w) => (
                <label key={w.track} className="flex items-baseline gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={weights.has(w.track)}
                    onChange={() => setWeights((x) => (x.has(w.track) ? new Set([...x].filter((t) => t !== w.track)) : new Set([...x, w.track])))}
                  />
                  <span>
                    <TrackBadge id={w.track} />{" "}
                    <span className="num font-medium">
                      {w.from.toFixed(1)} to {w.to.toFixed(1)}
                    </span>
                    <span className="muted">: {w.reason}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}

          {s.drillTarget && (
            <label className="flex items-baseline gap-2 text-sm">
              <input type="checkbox" checked={useDrill} onChange={(e) => setUseDrill(e.target.checked)} />
              <span>
                <span className="num font-medium">
                  Drill target {s.drillTarget.from} to {s.drillTarget.to} minutes
                </span>
                <span className="muted">: {s.drillTarget.reason}</span>
              </span>
            </label>
          )}

          {s.notes.length > 0 && (
            <ul className="space-y-1 text-sm">
              {s.notes.map((n) => (
                <li key={n} className="border-l-2 border-[var(--warn)] pl-2">
                  {n}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" onClick={save} disabled={!s}>
          Save review
        </button>
        {saved && (
          <span className="text-sm" role="status">
            {saved}
          </span>
        )}
      </div>
    </section>
  );
}
