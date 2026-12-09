import { useState } from "react";
import { getContent } from "../content";
import { StartingPointPicker } from "../components/StartingPoint";
import { PageHeader } from "../components/ui";
import { applyTheme, getThemeChoice, type ThemeChoice } from "../lib/theme";
import { useSettingsOrDefault } from "../lib/progress";
import { weekStart } from "../planner/weekly";
import { downloadJson, exportAll, importAll, resetProgress } from "../store/backup";
import { saveSettings, type CourseWeek } from "../store/db";

export function SettingsPage() {
  const s = useSettingsOrDefault();
  const c = getContent();
  const [msg, setMsg] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeChoice>(getThemeChoice());
  const [newWeek, setNewWeek] = useState<CourseWeek>({ weekStart: weekStart(Date.now()), modules: [] });

  const doExport = async () => {
    const data = await exportAll();
    downloadJson(data, `datadojo-backup-${new Date().toISOString().slice(0, 10)}.json`);
    setMsg("Backup downloaded.");
  };
  const doImport = async (file: File) => {
    try {
      const json = JSON.parse(await file.text());
      if (!confirm("Importing replaces all progress in this browser with the backup. Continue?")) return;
      const r = await importAll(json);
      setMsg(`Imported ${r.counts.attempts ?? 0} attempts and ${r.counts.reviews ?? 0} review states.`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const doReset = async () => {
    if (!confirm("Start over? This deletes all attempts, review schedules, plans, labs, projects, goal progress and your own cards in this browser. Your preferences stay. Export a backup first if you might want them back.")) return;
    await resetProgress();
    setMsg("Progress deleted. Today starts from scratch.");
    window.location.assign(`${import.meta.env.BASE_URL}`);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Settings and data" subtitle="Everything stays in this browser. Export a backup to move it." />
      {msg && (
        <div role="status" className="panel p-3 text-sm">
          {msg}
        </div>
      )}

      <section className="panel space-y-4 p-4">
        <h2 className="font-semibold">Practice</h2>
        <label className="block text-sm">
          New cards per day in the plan: <strong>{s.newCardsPerDay}</strong>
          <input type="range" min={0} max={20} step={1} value={s.newCardsPerDay} onChange={(e) => saveSettings({ newCardsPerDay: Number(e.target.value) })} className="mt-1 w-full" />
          <span className="muted block text-xs">Your own cards start first. Each new card adds a few reviews over the following weeks, so a small steady number works best.</span>
        </label>
        <label className="block text-sm">
          Session length: <strong>{s.sessionMinutes} min</strong>
          <input type="range" min={10} max={90} step={5} value={s.sessionMinutes} onChange={(e) => saveSettings({ sessionMinutes: Number(e.target.value) })} className="mt-1 w-full" />
        </label>
        <label className="block text-sm">
          Language balance: <strong>{Math.round((1 - s.languageBalance) * 100)}% R, {Math.round(s.languageBalance * 100)}% Python</strong>
          <input type="range" min={0} max={1} step={0.1} value={s.languageBalance} onChange={(e) => saveSettings({ languageBalance: Number(e.target.value) })} className="mt-1 w-full" />
        </label>
        <fieldset className="text-sm">
          <legend className="mb-1">Active goal tracks and their weight in the daily plan</legend>
          {c.curriculum.tracks.map((t) => (
            <div key={t.id} className="flex items-center gap-3 py-1">
              <label className="flex w-64 items-center gap-2">
                <input
                  type="checkbox"
                  checked={s.activeTracks.includes(t.id)}
                  onChange={(e) => saveSettings({ activeTracks: e.target.checked ? [...s.activeTracks, t.id] : s.activeTracks.filter((x) => x !== t.id) })}
                />
                {t.id}. {t.title}
              </label>
              <input
                type="range"
                min={0.2}
                max={2}
                step={0.1}
                value={s.trackWeights[t.id] ?? 1}
                aria-label={`Weight of track ${t.id}`}
                onChange={(e) => saveSettings({ trackWeights: { ...s.trackWeights, [t.id]: Number(e.target.value) } })}
              />
              <span className="muted w-8 text-xs">{(s.trackWeights[t.id] ?? 1).toFixed(1)}</span>
            </div>
          ))}
        </fieldset>
        <fieldset className="grid grid-cols-3 gap-3 text-sm">
          <legend className="mb-1">Weekly targets</legend>
          {(["drill_minutes", "labs", "project_hours"] as const).map((k) => (
            <label key={k}>
              {k.replace("_", " ")}
              <input
                type="number"
                className="input mt-1"
                min={0}
                value={s.weeklyTargets[k]}
                onChange={(e) => saveSettings({ weeklyTargets: { ...s.weeklyTargets, [k]: Number(e.target.value) } })}
              />
            </label>
          ))}
        </fieldset>
      </section>

      <section id="starting-point" className="panel space-y-3 p-4">
        <h2 className="font-semibold">Starting point</h2>
        <p className="muted text-sm">
          Tick the modules you already know. The daily plan then starts after them, instead of at the very beginning. They still come
          back now and then as warm-ups and short reviews.
        </p>
        <StartingPointPicker />
      </section>

      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">Focus weeks (optional)</h2>
        <p className="muted text-sm">Pick weeks when you want extra practice on certain modules: a course you follow, an interview you prepare, or a plan of your own. Exercises from those modules get more weight in that week's daily plan. Leave it empty to let the planner follow your goals and progress alone.</p>
        <ul className="space-y-1 text-sm">
          {[...s.courseCalendar].sort((a, b) => a.weekStart.localeCompare(b.weekStart)).map((w) => (
            <li key={w.weekStart} className="flex items-center gap-2">
              <span className="font-mono">{w.weekStart}</span>
              <span>{w.modules.join(", ")}</span>
              {w.note && <span className="muted">({w.note})</span>}
              <button className="btn btn-ghost ml-auto text-xs" onClick={() => saveSettings({ courseCalendar: s.courseCalendar.filter((x) => x.weekStart !== w.weekStart) })}>
                Remove
              </button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-end gap-2 text-sm">
          <label>
            Week starting (Monday)
            <input type="date" className="input mt-1" value={newWeek.weekStart} onChange={(e) => setNewWeek({ ...newWeek, weekStart: weekStart(new Date(e.target.value).getTime() + 43_200_000) })} />
          </label>
          <label className="min-w-48">
            Fill from a course (optional)
            <select
              className="input mt-1"
              value=""
              onChange={(e) => {
                const l = [c.curriculum.course, ...c.curriculum.other_courses].flatMap((x) => x.lectures).find((_, i) => `${i}` === e.target.value);
                if (l) setNewWeek({ ...newWeek, modules: l.modules, note: l.title });
              }}
            >
              <option value="">Choose a course topic...</option>
              {[c.curriculum.course, ...c.curriculum.other_courses]
                .flatMap((x) => x.lectures.map((l) => ({ l, course: x.title })))
                .map(({ l, course }, i) => (
                  <option key={i} value={i}>
                    {course.slice(0, 24)}: {l.title}
                  </option>
                ))}
            </select>
          </label>
          <label className="min-w-48 flex-1">
            Modules
            <select
              multiple
              className="input mt-1 h-24"
              value={newWeek.modules}
              onChange={(e) => setNewWeek({ ...newWeek, modules: [...e.target.selectedOptions].map((o) => o.value) })}
            >
              {c.modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} {m.title}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-40 flex-1">
            Note
            <input className="input mt-1" value={newWeek.note ?? ""} onChange={(e) => setNewWeek({ ...newWeek, note: e.target.value })} placeholder="Lecture 7: joins" />
          </label>
          <button
            className="btn btn-primary"
            disabled={!newWeek.modules.length}
            onClick={() => saveSettings({ courseCalendar: [...s.courseCalendar.filter((x) => x.weekStart !== newWeek.weekStart), newWeek] })}
          >
            Add week
          </button>
        </div>
      </section>

      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">Appearance</h2>
        <div className="flex gap-2" role="radiogroup" aria-label="Theme">
          {(["system", "light", "dark"] as ThemeChoice[]).map((t) => (
            <button
              key={t}
              role="radio"
              aria-checked={theme === t}
              className={`btn ${theme === t ? "btn-primary" : ""}`}
              onClick={() => {
                setTheme(t);
                applyTheme(t);
                saveSettings({ theme: t });
              }}
            >
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </section>

      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">Backup</h2>
        <p className="muted text-sm">Export all attempts, schedules, labs, projects, goals and settings as one JSON file. Import replaces what is in this browser.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={doExport} data-testid="export">
            Export JSON
          </button>
          <label className="btn cursor-pointer">
            Import JSON
            <input type="file" accept="application/json,.json" className="sr-only" data-testid="import" onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
          </label>
        </div>
      </section>

      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">Start over</h2>
        <p className="muted text-sm">
          Delete all progress in this browser and begin again from today: attempts, review schedules, daily plans, labs, projects, goal progress and your own cards. Your
          preferences (session length, languages, tracks, theme, AI tutor) stay. You will be asked for your starting point again.
        </p>
        <button className="btn" onClick={doReset} data-testid="reset-progress">
          Delete all progress
        </button>
      </section>

      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">AI tutor (optional)</h2>
        <p className="muted text-sm">
          Off by default. When on, the hint button can ask Claude for a hint, and written explanations can get feedback. It uses your own Anthropic API key, stored only in this
          browser, and sends the exercise and your code to the Claude API. The app works fully without it.
        </p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={s.tutorEnabled} onChange={(e) => saveSettings({ tutorEnabled: e.target.checked })} /> Enable the AI tutor
        </label>
        {s.tutorEnabled && (
          <div className="grid gap-3 text-sm md:grid-cols-2">
            <label>
              API key
              <input type="password" className="input mt-1" autoComplete="off" value={s.tutorApiKey} onChange={(e) => saveSettings({ tutorApiKey: e.target.value })} />
            </label>
            <label>
              Model
              <input className="input mt-1" value={s.tutorModel} onChange={(e) => saveSettings({ tutorModel: e.target.value })} />
            </label>
          </div>
        )}
      </section>
    </div>
  );
}
