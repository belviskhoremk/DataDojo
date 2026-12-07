import Dexie, { type EntityTable } from "dexie";
import type { CheckResult } from "../grading/grade";

export type AttemptKind = "item" | "card" | "lab_step" | "lab" | "exam";
export type Outcome = "solved" | "solved_with_help" | "failed" | "gave_up" | "self_rated";

export interface Attempt {
  id?: number;
  itemId: string;
  kind: AttemptKind;
  timestamp: number;
  language?: string;
  module?: string;
  skills: string[];
  code?: string;
  answer?: string;
  checks?: CheckResult[];
  passed: boolean;
  hintsUsed: number;
  retries: number;
  solutionViewed: boolean;
  durationMs: number;
  /** FSRS rating 1 to 4 applied to the schedule, if any. */
  rating?: number;
  outcome: Outcome;
  sessionId?: string;
  examId?: string;
}

/** FSRS memory state per reviewable (exercise or card). Dates are epoch ms. */
export interface ReviewState {
  itemId: string;
  kind: "item" | "card";
  due: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review?: number;
}

export interface LabProgress {
  key: string; // `${labId}:${language}`
  labId: string;
  language: string;
  code: Record<string, string>;
  passed: Record<string, boolean>;
  answers: Record<string, number[]>;
  conclusion: string;
  startedAt: number;
  completedAt?: number;
  minutes?: number;
}

export interface ProjectProgress {
  projectId: string;
  status: "not_started" | "in_progress" | "done";
  milestones: Record<string, number | undefined>;
  links: { repo?: string; report?: string; writeup?: string };
  rubric: Record<string, "excellent" | "adequate" | "needs_work" | undefined>;
  notes: string;
  /** Total hours: the sum of `log`, plus any hours entered before the log existed. */
  hours: number;
  /** Work sessions, so weekly project hours are counted in the week they happened. */
  log?: { date: string; hours: number; note: string }[];
  startedAt?: number;
  completedAt?: number;
  downloadedAt?: number;
}

export interface WeeklyReview {
  weekStart: string; // YYYY-MM-DD (Monday)
  wentWell: string;
  wasHard: string;
  focus: string;
  focusModules: string[];
  createdAt: number;
  /** Adjustments the learner accepted from the review's suggestions. */
  applied?: { trackWeights?: Record<string, number>; drillMinutes?: number };
}

export interface CourseWeek {
  weekStart: string;
  modules: string[];
  note?: string;
}

export interface SemesterEvent {
  id: string;
  date: string;
  title: string;
  kind: "exam" | "deadline" | "milestone" | "other";
  /** For exams: the modules it covers, weighted up in daily sessions before it. */
  modules?: string[];
}

export interface Settings {
  id: "settings";
  sessionMinutes: number;
  languageBalance: number; // 0 = all R, 1 = all Python
  activeTracks: string[];
  trackWeights: Record<string, number>;
  theme: "system" | "light" | "dark";
  courseCalendar: CourseWeek[];
  events: SemesterEvent[];
  tutorEnabled: boolean;
  tutorApiKey: string;
  tutorModel: string;
  weeklyTargets: { drill_minutes: number; labs: number; project_hours: number };
  focusModules: string[];
  seed: number;
  /** New cards started per day in the daily plan. */
  newCardsPerDay: number;
  /** Modules the learner already knows: their skills count as Practiced until attempts say otherwise. */
  knownModules: string[];
  /** The first-launch question about the starting point was answered or dismissed. */
  startingPointSet: boolean;
}

/** User edits to goal tracks; content/goals.yaml provides defaults. */
export interface GoalOverride {
  trackId: string;
  targetDates: Record<string, string>;
  doneMilestones: Record<string, number>;
  customMilestones: { id: string; title: string; target?: string }[];
  note: string;
}

export interface Draft {
  key: string;
  code: string;
  updatedAt: number;
}

export interface DayPlan {
  date: string;
  minutes: number;
  entries: { ref: string; kind: string; reason: string; reviewOf?: string }[];
  completed: string[];
  minimum?: string[];
  /** A catch-up plan: reviews may fill the whole session. */
  catchUp?: boolean;
  /** The modules the day's new practice comes from. */
  modules?: string[];
}

/** A card written by the learner, or made from their own lab or project work. */
export interface MyCard {
  id: string; // "my-..."
  front: string;
  back: string;
  code_r?: string;
  code_python?: string;
  code_sql?: string;
  module: string;
  skills: string[];
  tracks: string[];
  source?: { kind: "exercise" | "lab" | "project" | "manual"; id?: string; title?: string };
  createdAt: number;
  updatedAt?: number;
}

export class DojoDB extends Dexie {
  attempts!: EntityTable<Attempt, "id">;
  reviews!: EntityTable<ReviewState, "itemId">;
  labs!: EntityTable<LabProgress, "key">;
  projects!: EntityTable<ProjectProgress, "projectId">;
  weeklyReviews!: EntityTable<WeeklyReview, "weekStart">;
  settings!: EntityTable<Settings, "id">;
  goals!: EntityTable<GoalOverride, "trackId">;
  drafts!: EntityTable<Draft, "key">;
  plans!: EntityTable<DayPlan, "date">;
  myCards!: EntityTable<MyCard, "id">;

  constructor(name = "datadojo") {
    super(name);
    this.version(1).stores({
      attempts: "++id, itemId, kind, timestamp, module, passed, examId",
      reviews: "itemId, kind, due",
      labs: "key, labId",
      projects: "projectId, status",
      weeklyReviews: "weekStart",
      settings: "id",
      goals: "trackId",
      drafts: "key",
      plans: "date",
    });
    this.version(2).stores({ myCards: "id, module, createdAt" });
  }
}

export const db = new DojoDB();

export const DEFAULT_SETTINGS: Settings = {
  id: "settings",
  sessionMinutes: 30,
  languageBalance: 0.5,
  activeTracks: ["A", "B", "C", "D"],
  trackWeights: { A: 1, B: 1, C: 0.6, D: 0.6 },
  theme: "system",
  courseCalendar: [],
  events: [],
  tutorEnabled: false,
  tutorApiKey: "",
  tutorModel: "claude-opus-5-5",
  weeklyTargets: { drill_minutes: 150, labs: 1, project_hours: 3 },
  focusModules: [],
  seed: 1,
  newCardsPerDay: 5,
  knownModules: [],
  startingPointSet: false,
};

export async function getSettings(d: DojoDB = db): Promise<Settings> {
  const s = await d.settings.get("settings");
  return { ...DEFAULT_SETTINGS, ...(s ?? {}) };
}

export async function saveSettings(patch: Partial<Settings>, d: DojoDB = db): Promise<void> {
  const cur = await getSettings(d);
  await d.settings.put({ ...cur, ...patch, id: "settings" });
}
