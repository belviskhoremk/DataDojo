import { createEmptyCard, fsrs, Rating, type Card as FsrsCard, type Grade } from "ts-fsrs";
import type { Outcome, ReviewState } from "../store/db";

export { Rating };

const scheduler = fsrs({ enable_fuzz: false, request_retention: 0.9, maximum_interval: 365 });

export interface OutcomeInput {
  passed: boolean;
  firstTry: boolean;
  hintsUsed: number;
  solutionViewed: boolean;
  gaveUp: boolean;
  durationMs: number;
  estimatedMinutes: number;
  /** Self-graded items (cards, explain) give the rating directly. */
  selfRating?: Grade;
}

/**
 * Maps an attempt outcome to an FSRS rating:
 * first-try solve without hints = Good (Easy if fast), solved with hints or
 * retries = Hard, gave up or opened the solution = Again.
 */
export function outcomeToRating(o: OutcomeInput): Grade {
  if (o.selfRating) return o.selfRating;
  if (o.gaveUp || o.solutionViewed || !o.passed) return Rating.Again;
  if (o.hintsUsed > 0 || !o.firstTry) return Rating.Hard;
  const fast = o.durationMs < o.estimatedMinutes * 60_000 * 0.5;
  return fast ? Rating.Easy : Rating.Good;
}

export function outcomeLabel(o: OutcomeInput): Outcome {
  if (o.selfRating) return "self_rated";
  if (o.gaveUp || o.solutionViewed) return "gave_up";
  if (!o.passed) return "failed";
  if (o.hintsUsed > 0 || !o.firstTry) return "solved_with_help";
  return "solved";
}

function toCard(s: ReviewState): FsrsCard {
  return {
    due: new Date(s.due),
    stability: s.stability,
    difficulty: s.difficulty,
    elapsed_days: s.elapsed_days,
    scheduled_days: s.scheduled_days,
    learning_steps: s.learning_steps,
    reps: s.reps,
    lapses: s.lapses,
    state: s.state,
    last_review: s.last_review ? new Date(s.last_review) : undefined,
  } as FsrsCard;
}

function fromCard(itemId: string, kind: ReviewState["kind"], c: FsrsCard): ReviewState {
  return {
    itemId,
    kind,
    due: c.due.getTime(),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: (c as unknown as { elapsed_days?: number }).elapsed_days ?? 0,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    last_review: c.last_review ? c.last_review.getTime() : undefined,
  };
}

export function newReview(itemId: string, kind: ReviewState["kind"], now: Date): ReviewState {
  return fromCard(itemId, kind, createEmptyCard(now));
}

/** Next memory state after a review with the given rating. */
export function schedule(prev: ReviewState | undefined, itemId: string, kind: ReviewState["kind"], rating: Grade, now: Date): ReviewState {
  const card = prev ? toCard(prev) : createEmptyCard(now);
  const next = scheduler.next(card, now, rating);
  return fromCard(itemId, kind, next.card);
}

/** Days until due for each rating, for showing on card buttons. */
export function previewIntervals(prev: ReviewState | undefined, now: Date): Record<number, number> {
  const card = prev ? toCard(prev) : createEmptyCard(now);
  const out: Record<number, number> = {};
  for (const g of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as Grade[]) {
    const n = scheduler.next(card, now, g).card;
    out[g] = (n.due.getTime() - now.getTime()) / 86_400_000;
  }
  return out;
}

export function formatInterval(days: number): string {
  if (days < 1 / 24) return `${Math.max(1, Math.round(days * 1440))} min`;
  if (days < 1) return `${Math.round(days * 24)} h`;
  if (days < 31) return `${Math.round(days)} d`;
  if (days < 365) return `${Math.round(days / 30)} mo`;
  return `${(days / 365).toFixed(1)} y`;
}
