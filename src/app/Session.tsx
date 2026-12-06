import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getContent } from "../content";
import { CardReview } from "../components/CardReview";
import { ExerciseView } from "../components/ExerciseView";
import { PageHeader, ProgressBar } from "../components/ui";
import { useCardLookup } from "../lib/cards";
import { markPlanDone, todaysPlan } from "../lib/plan";
import type { DayPlan } from "../store/db";

export function SessionPage() {
  const [params] = useSearchParams();
  const minimum = params.get("min") === "1";
  const c = getContent();
  const [plan, setPlan] = useState<(DayPlan & { minimum?: string[] }) | null>(null);
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const sessionId = useMemo(() => `s_${Date.now().toString(36)}`, []);
  const cardOf = useCardLookup();

  useEffect(() => {
    todaysPlan().then((p) => {
      setPlan(p);
    });
  }, []);

  const refs = useMemo(() => {
    if (!plan) return [];
    const all = minimum && plan.minimum?.length ? plan.minimum : plan.entries.map((e) => e.ref);
    return all.filter((r) => !plan.completed.includes(r));
  }, [plan, minimum]);
  // Freeze the queue at the start so completing items does not reshuffle it.
  const [queue, setQueue] = useState<string[] | null>(null);
  useEffect(() => {
    if (plan && queue === null) setQueue(refs);
  }, [plan, refs, queue]);

  if (!plan || !queue || !cardOf) return <div className="muted text-sm">Loading your session...</div>;
  if (!queue.length || index >= queue.length) {
    return (
      <div className="panel mx-auto max-w-xl space-y-3 p-8 text-center">
        <h1 className="display text-[1.6rem] font-bold">Session complete</h1>
        <p className="muted text-sm">Your progress is saved. Reviews are scheduled with spaced repetition.</p>
        <div className="flex justify-center gap-2">
          <Link to="/" className="btn">
            Back to Today
          </Link>
          <Link to="/progress" className="btn btn-primary">
            See progress
          </Link>
        </div>
      </div>
    );
  }
  const ref = queue[index];
  const [kind, id] = ref.split(":");
  const next = async () => {
    await markPlanDone(ref);
    setFinished(false);
    setIndex((i) => i + 1);
  };
  return (
    <div className="space-y-6">
      <PageHeader
        title={minimum ? "Minimum session" : "Today's session"}
        subtitle={`Step ${index + 1} of ${queue.length}`}
        actions={
          <>
            <button className="btn" onClick={next}>
              Skip
            </button>
            <Link to="/" className="btn btn-ghost">
              Exit
            </Link>
          </>
        }
      />
      <ProgressBar value={index / queue.length} label="Session progress" />
      {kind === "card" && cardOf(id) ? (
        <CardReview card={cardOf(id)!} onRated={next} sessionId={sessionId} />
      ) : kind === "item" && c.byId.item.get(id) ? (
        <div className="space-y-4">
          <ExerciseView item={c.byId.item.get(id)!} mode="session" sessionId={sessionId} onFinished={() => setFinished(true)} />
          <div className="flex justify-end">
            <button className={`btn ${finished ? "btn-primary" : ""}`} onClick={next} data-testid="next-step">
              {finished ? "Next" : "Next (skip this one)"}
            </button>
          </div>
        </div>
      ) : (
        <div className="muted">
          This item no longer exists. <button className="btn" onClick={next}>Continue</button>
        </div>
      )}
    </div>
  );
}
