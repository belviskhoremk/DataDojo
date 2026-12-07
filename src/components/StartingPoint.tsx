import { useState } from "react";
import { getContent } from "../content";
import { GROUP_TITLE } from "../lib/modules";
import { refreshUnstartedPlan } from "../lib/plan";
import { useSettingsOrDefault } from "../lib/progress";
import { saveSettings } from "../store/db";

/**
 * Lets the learner tick the modules they already know, so the daily plan starts at their level. Known
 * modules count as practiced until the learner's own attempts say otherwise.
 */
export function StartingPointPicker({ onSaved, compact = false }: { onSaved?: () => void; compact?: boolean }) {
  const c = getContent();
  const s = useSettingsOrDefault();
  const [known, setKnown] = useState<Set<string>>(new Set(s.knownModules));
  const [saved, setSaved] = useState(false);
  const groups = [...new Set(c.modules.map((m) => m.group))];
  const toggle = (id: string) => {
    setSaved(false);
    setKnown((k) => {
      const n = new Set(k);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };
  const save = async () => {
    const order = new Map(c.modules.map((m, i) => [m.id, i]));
    await saveSettings({ knownModules: [...known].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)), startingPointSet: true });
    await refreshUnstartedPlan();
    setSaved(true);
    onSaved?.();
  };
  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <fieldset key={g} className="space-y-1">
          <legend className="text-sm font-medium">{GROUP_TITLE[g] ?? g}</legend>
          <div className={`grid gap-x-4 gap-y-1 ${compact ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
            {c.modules
              .filter((m) => m.group === g)
              .map((m) => (
                <label key={m.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={known.has(m.id)} onChange={() => toggle(m.id)} />
                  <span>
                    <span className="num muted text-xs">{m.id}</span> {m.title}
                  </span>
                </label>
              ))}
          </div>
        </fieldset>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" onClick={save} data-testid="save-starting-point">
          Save starting point
        </button>
        <span className="muted text-xs" role="status">
          {saved
            ? `Saved: ${known.size} module${known.size === 1 ? "" : "s"} marked as known. Today's plan was rebuilt if you had not started it.`
            : "Tick only what you could do without looking things up. If an item on a known module goes wrong, the planner brings that skill back."}
        </span>
      </div>
    </div>
  );
}
