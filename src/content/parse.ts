import type { z } from "zod";
import {
  Card,
  CardFile,
  Curriculum,
  EcosystemEntry,
  GalleryEntry,
  Goals,
  Item,
  Lab,
  Project,
  Rosetta,
  UseCase,
  type CodeVariant,
  type LabRaw,
  type Module,
  type Skill,
} from "./schemas";

export interface RawFile {
  file: string;
  data: unknown;
}
export interface RawContentLike {
  curriculum: unknown;
  goals: unknown;
  rosetta: unknown;
  items: RawFile[];
  cards: RawFile[];
  labs: RawFile[];
  projects: RawFile[];
  usecases: RawFile[];
  gallery: RawFile[];
  ecosystem: RawFile[];
  /** Database sandbox fixtures: path under content/db/fixtures -> file text. */
  fixtures?: Record<string, string>;
}

export interface ContentError {
  file: string;
  message: string;
}

export type LabCodeStep = {
  id: string;
  type: "code";
  title: string;
  task: string;
  hints: string[];
  explanation?: string;
  variants: { r?: CodeVariant; python?: CodeVariant };
};
export type LabQuestionStep = {
  id: string;
  type: "interpret" | "choose";
  title?: string;
  question: string;
  choices: { text: string; correct: boolean; why: string }[];
};
export type LabStep = LabCodeStep | LabQuestionStep;
export type LabT = Omit<LabRaw, "steps" | "packages"> & {
  steps: LabStep[];
  packages: { r: string[]; python: string[] };
  languages: ("r" | "python")[];
};

export type ItemT = z.infer<typeof Item> & { file: string };
export type CardT = z.infer<typeof Card> & { module: string; file: string };

export interface Content {
  curriculum: z.infer<typeof Curriculum>;
  goals: z.infer<typeof Goals>;
  modules: Module[];
  skills: Skill[];
  items: ItemT[];
  cards: CardT[];
  labs: LabT[];
  projects: z.infer<typeof Project>[];
  usecases: z.infer<typeof UseCase>[];
  gallery: z.infer<typeof GalleryEntry>[];
  rosetta: z.infer<typeof Rosetta>["rows"];
  ecosystem: z.infer<typeof EcosystemEntry>[];
  fixtures: Record<string, string>;
  byId: {
    item: Map<string, ItemT>;
    card: Map<string, CardT>;
    skill: Map<string, Skill>;
    module: Map<string, Module>;
    lab: Map<string, LabT>;
  };
}

function fmt(err: z.ZodError): string {
  return err.issues
    .slice(0, 6)
    .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
    .join("; ");
}

function normalizeLab(raw: LabRaw): LabT {
  const languages: ("r" | "python")[] = raw.language === "both" ? ["r", "python"] : [raw.language];
  const packages = Array.isArray(raw.packages)
    ? { r: raw.language === "r" ? raw.packages : [], python: raw.language === "python" ? raw.packages : [] }
    : { r: raw.packages.r ?? [], python: raw.packages.python ?? [] };
  const steps: LabStep[] = raw.steps.map((s) => {
    if (s.type === "interpret" || s.type === "choose") return s as LabQuestionStep;
    const code = s as Extract<LabRaw["steps"][number], { task: string }>;
    const variants: LabCodeStep["variants"] = {};
    if (code.r) variants.r = code.r;
    if (code.python) variants.python = code.python;
    if (code.solution && code.checks && raw.language !== "both") {
      variants[raw.language] = { starter: code.starter ?? "", solution: code.solution, checks: code.checks };
    }
    return {
      id: code.id,
      type: "code",
      title: code.title,
      task: code.task,
      hints: code.hints ?? [],
      explanation: code.explanation,
      variants,
    };
  });
  return { ...raw, packages, steps, languages };
}

export function parseContent(raw: RawContentLike): { content: Content; errors: ContentError[] } {
  const errors: ContentError[] = [];
  const safe = <T>(schema: z.ZodType<T>, data: unknown, file: string): T | null => {
    const r = schema.safeParse(data);
    if (!r.success) {
      errors.push({ file, message: fmt(r.error) });
      return null;
    }
    return r.data;
  };

  const curriculum = safe(Curriculum, raw.curriculum, "curriculum.yaml") ?? {
    tracks: [],
    course: { title: "", lectures: [] },
    other_courses: [],
    books: { r4ds: [], pda: [] },
    modules: [],
  };
  const goals = safe(Goals, raw.goals, "goals.yaml") ?? { weekly_targets: { drill_minutes: 150, labs: 1, project_hours: 3 }, tracks: [] };
  const rosetta = safe(Rosetta, raw.rosetta ?? { rows: [] }, "rosetta.yaml")?.rows ?? [];

  const modules = curriculum.modules;
  const skills: Skill[] = modules.flatMap((m) => m.skills.map((s) => ({ ...s, module: m.id })));

  const items: ItemT[] = [];
  for (const f of raw.items) {
    const docs = Array.isArray(f.data) ? f.data : [f.data];
    for (const d of docs) {
      const it = safe(Item, d, f.file);
      if (it) items.push({ ...it, file: f.file });
    }
  }
  const cards: CardT[] = [];
  for (const f of raw.cards) {
    const cf = safe(CardFile, f.data, f.file);
    if (cf) for (const c of cf.cards) cards.push({ ...c, module: cf.module, file: f.file });
  }
  const labs = raw.labs.flatMap((f) => {
    const l = safe(Lab, f.data, f.file);
    return l ? [normalizeLab(l)] : [];
  });
  const projects = raw.projects.flatMap((f) => safe(Project, f.data, f.file) ?? []);
  const usecases = raw.usecases.flatMap((f) => safe(UseCase, f.data, f.file) ?? []);
  const gallery = raw.gallery.flatMap((f) => safe(GalleryEntry, f.data, f.file) ?? []);
  const ecosystem = raw.ecosystem.flatMap((f) => safe(EcosystemEntry, f.data, f.file) ?? []);

  const content: Content = {
    curriculum,
    goals,
    modules,
    skills,
    items,
    cards,
    labs,
    projects,
    usecases,
    gallery,
    rosetta,
    ecosystem,
    fixtures: raw.fixtures ?? {},
    byId: {
      item: new Map(items.map((i) => [i.id, i])),
      card: new Map(cards.map((c) => [c.id, c])),
      skill: new Map(skills.map((s) => [s.id, s])),
      module: new Map(modules.map((m) => [m.id, m])),
      lab: new Map(labs.map((l) => [l.id, l])),
    },
  };
  return { content, errors };
}
