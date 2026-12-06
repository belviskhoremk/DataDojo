import { useEffect, useRef, useState } from "react";
import { Rating, type Grade } from "ts-fsrs";
import type { CardT } from "../content/parse";
import { formatInterval, previewIntervals } from "../planner/fsrs";
import { recordCardReview } from "../lib/progress";
import { db, type ReviewState } from "../store/db";
import { CodeBlock } from "./ItemParts";
import { Markdown } from "./Markdown";
import { BeyondBadge } from "./ui";

const BUTTONS: [Grade, string, string][] = [
  [Rating.Again, "Again", "1"],
  [Rating.Hard, "Hard", "2"],
  [Rating.Good, "Good", "3"],
  [Rating.Easy, "Easy", "4"],
];

/** Flashcard with self-rating. Space flips, 1 to 4 rate. */
export function CardReview({ card, onRated, sessionId }: { card: CardT; onRated: (g: Grade) => void; sessionId?: string }) {
  const [flipped, setFlipped] = useState(false);
  const [state, setState] = useState<ReviewState | undefined>();
  const start = useRef(Date.now());
  useEffect(() => {
    setFlipped(false);
    start.current = Date.now();
    db.reviews.get(card.id).then(setState);
  }, [card.id]);
  const rate = async (g: Grade) => {
    await recordCardReview(card, g, Date.now() - start.current, sessionId);
    onRated(g);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["INPUT", "TEXTAREA"].includes((e.target as HTMLElement).tagName)) return;
      if (e.key === " " && !flipped) {
        e.preventDefault();
        setFlipped(true);
      } else if (flipped && ["1", "2", "3", "4"].includes(e.key)) rate(Number(e.key) as Grade);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const intervals = previewIntervals(state, new Date());
  return (
    <div className="panel mx-auto max-w-2xl space-y-4 p-6" aria-live="polite">
      <div className="flex items-center gap-2">
        <span className="chip">Card</span>
        <span className="chip">{card.module}</span>
        {card.beyond_course && <BeyondBadge />}
      </div>
      <Markdown text={card.front} className="text-lg" />
      {flipped ? (
        <div className="space-y-3 border-t border-[var(--border)] pt-4">
          <Markdown text={card.back} />
          {card.code_r && <CodeBlock code={card.code_r} language="r" />}
          {card.code_python && <CodeBlock code={card.code_python} language="python" />}
          {card.code_sql && <CodeBlock code={card.code_sql} language="sql" />}
          <div className="flex flex-wrap gap-2 pt-2" role="group" aria-label="Rate your recall">
            {BUTTONS.map(([g, label, key]) => (
              <button key={g} className="btn flex-col" onClick={() => rate(g)}>
                <span>
                  {label} <span className="kbd">{key}</span>
                </span>
                <span className="muted text-xs">{formatInterval(intervals[g])}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <button className="btn btn-primary" onClick={() => setFlipped(true)}>
          Show answer <span className="kbd">Space</span>
        </button>
      )}
    </div>
  );
}
