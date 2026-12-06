import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Shared                                                              */
/* ------------------------------------------------------------------ */

export const LANGUAGES = ["r", "python", "sql"] as const;
export const Language = z.enum(LANGUAGES);
export type Language = z.infer<typeof Language>;

/** Languages that have a runtime of their own. SQL runs on DuckDB inside Pyodide. */
export const CodeLanguage = z.enum(["r", "python"]);
export type CodeLanguage = z.infer<typeof CodeLanguage>;

export const TrackId = z.enum(["A", "B", "C", "D"]);
export type TrackId = z.infer<typeof TrackId>;

const id = z.string().regex(/^[a-z0-9][a-z0-9.\-_]*$/, "ids are lowercase, digits, dots, dashes, underscores");

export const Sources = z
  .object({
    course: z.array(z.string()).optional(),
    r4ds: z.array(z.number().int().min(1).max(29)).optional(),
    pda: z.array(z.union([z.number().int().min(1).max(13), z.enum(["A", "B"])])).optional(),
    docs: z.array(z.string().url()).optional(),
    other: z.array(z.string()).optional(),
  })
  .strict();
export type Sources = z.infer<typeof Sources>;

/* ------------------------------------------------------------------ */
/* Checks                                                              */
/* ------------------------------------------------------------------ */

export const CompareOptions = z
  .object({
    ignore_row_order: z.boolean().optional(),
    ignore_col_order: z.boolean().optional(),
    ignore_index: z.boolean().optional(),
    tolerance: z.number().nonnegative().optional(),
    check_types: z.boolean().optional(),
    ignore_names: z.boolean().optional(),
  })
  .strict();
export type CompareOptions = z.infer<typeof CompareOptions>;

const checkBase = { label: z.string().optional(), hint: z.string().optional() };

export const PlotExpect = z
  .object({
    geoms: z.array(z.string()).optional(),
    aes: z.record(z.string(), z.string()).optional(),
    facets: z.array(z.string()).optional(),
    labels: z.array(z.enum(["title", "subtitle", "x", "y", "caption", "colour", "fill"])).optional(),
    scales: z.record(z.string(), z.string()).optional(),
    axes: z.number().int().positive().optional(),
    coord_flip: z.boolean().optional(),
    match_solution: z.array(z.enum(["geoms", "aes", "facets", "scales", "axes"])).optional(),
  })
  .strict();
export type PlotExpect = z.infer<typeof PlotExpect>;

export const Check = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("compare_object"), name: z.string(), options: CompareOptions.optional(), ...checkBase }).strict(),
  z.object({ kind: z.literal("exists"), name: z.string(), class: z.string().optional(), ...checkBase }).strict(),
  z
    .object({
      kind: z.literal("columns"),
      name: z.string(),
      columns: z.array(z.string()).min(1),
      mode: z.enum(["exact", "at_least"]).default("exact"),
      ...checkBase,
    })
    .strict(),
  z
    .object({
      kind: z.literal("value_range"),
      name: z.string(),
      min: z.number().optional(),
      max: z.number().optional(),
      ...checkBase,
    })
    .strict(),
  z.object({ kind: z.literal("code_uses"), pattern: z.string(), message: z.string(), ...checkBase }).strict(),
  z.object({ kind: z.literal("code_avoids"), pattern: z.string(), message: z.string(), ...checkBase }).strict(),
  z.object({ kind: z.literal("plot"), object: z.string().optional(), expect: PlotExpect, ...checkBase }).strict(),
  z
    .object({
      kind: z.literal("output"),
      expected: z.string().optional(),
      contains: z.array(z.string()).optional(),
      ...checkBase,
    })
    .strict(),
  z.object({ kind: z.literal("sql_result"), options: CompareOptions.optional(), ...checkBase }).strict(),
  z.object({ kind: z.literal("custom"), name: z.string(), code: z.string(), ...checkBase }).strict(),
]);
export type Check = z.infer<typeof Check>;

/* ------------------------------------------------------------------ */
/* Exercises                                                           */
/* ------------------------------------------------------------------ */

export const ITEM_TYPES = [
  "write",
  "predict",
  "fix",
  "translate",
  "choose",
  "interpret",
  "parsons",
  "recreate_chart",
  "critique_chart",
  "sql",
  "explain",
  "db",
] as const;
export const ItemType = z.enum(ITEM_TYPES);
export type ItemType = z.infer<typeof ItemType>;

export const Choice = z.object({ text: z.string(), correct: z.boolean(), why: z.string() }).strict();
export type Choice = z.infer<typeof Choice>;

export const Figure = z
  .object({ language: CodeLanguage, code: z.string(), alt: z.string() })
  .strict();
export type Figure = z.infer<typeof Figure>;

/** A small property graph shown with Cypher items: labelled nodes with properties and typed relationships. */
const GraphValue = z.union([z.string(), z.number(), z.boolean()]);
export const PropertyGraph = z
  .object({
    description: z.string().optional(),
    nodes: z
      .array(z.object({ id: z.string(), labels: z.array(z.string()).min(1), props: z.record(z.string(), GraphValue).default({}) }).strict())
      .min(1),
    rels: z.array(z.object({ from: z.string(), to: z.string(), type: z.string(), props: z.record(z.string(), GraphValue).default({}) }).strict()).default([]),
    positions: z.record(z.string(), z.tuple([z.number(), z.number()])).optional(),
  })
  .strict()
  .superRefine((g, ctx) => {
    const ids = new Set(g.nodes.map((n) => n.id));
    if (ids.size !== g.nodes.length) ctx.addIssue({ code: "custom", message: "graph: node ids must be unique" });
    for (const r of g.rels)
      for (const end of [r.from, r.to]) if (!ids.has(end)) ctx.addIssue({ code: "custom", message: `graph: relationship ${r.from}-[:${r.type}]->${r.to} uses unknown node ${end}` });
  });
export type PropertyGraphT = z.infer<typeof PropertyGraph>;

const itemBase = {
  id,
  title: z.string().min(3),
  language: Language,
  module: z.string(),
  skills: z.array(z.string()).min(1),
  tracks: z.array(TrackId).min(1),
  difficulty: z.number().int().min(1).max(5),
  estimated_minutes: z.number().positive().max(60),
  packages: z.array(z.string()).default([]),
  datasets: z.array(z.string()).default([]),
  sources: Sources.optional(),
  prompt: z.string(),
  hints: z.array(z.string()).default([]),
  explanation: z.string(),
  other_language: z.object({ r: z.string().optional(), python: z.string().optional(), sql: z.string().optional() }).strict().optional(),
  pitfalls: z.array(z.string()).default([]),
  beyond_course: z.boolean().default(false),
  interview: z.boolean().default(false),
  tags: z.array(z.string()).default([]),
};

const codeFields = {
  setup: z.string().optional(),
  starter: z.string().default(""),
  solution: z.string(),
  checks: z.array(Check).min(1),
  timeout_s: z.number().positive().max(120).optional(),
};

export const WriteItem = z.object({ ...itemBase, type: z.literal("write"), ...codeFields }).strict();
export const FixItem = z
  .object({ ...itemBase, type: z.literal("fix"), ...codeFields, broken_code: z.string() })
  .strict();
export const RecreateChartItem = z
  .object({ ...itemBase, type: z.literal("recreate_chart"), ...codeFields })
  .strict();
export const TranslateItem = z
  .object({
    ...itemBase,
    type: z.literal("translate"),
    from: Language,
    to: Language,
    source_code: z.string(),
    setup: z.string().optional(),
    source_setup: z.string().optional(),
    starter: z.string().default(""),
    solution: z.string(),
    compare: z.array(z.object({ name: z.string(), options: CompareOptions.optional() }).strict()).min(1),
    checks: z.array(Check).default([]),
  })
  .strict();
export const PredictItem = z
  .object({
    ...itemBase,
    type: z.literal("predict"),
    code: z.string(),
    /** Shown instead of the item language on the code, for languages the app does not run (Cypher). */
    code_language: z.enum(["cypher", "mongo", "redis"]).optional(),
    graph: PropertyGraph.optional(),
    answer: z.string().optional(),
    accept: z.array(z.string()).default([]),
    choices: z.array(Choice).optional(),
    verify_output: z.boolean().default(true),
  })
  .strict();
export const ChooseItem = z
  .object({
    ...itemBase,
    type: z.literal("choose"),
    scenario: z.string().optional(),
    graph: PropertyGraph.optional(),
    figure: Figure.optional(),
    output: z.string().optional(),
    choices: z.array(Choice).min(2),
  })
  .strict();
export const InterpretItem = z
  .object({ ...ChooseItem.shape, type: z.literal("interpret") })
  .strict();
export const ParsonsItem = z
  .object({
    ...itemBase,
    type: z.literal("parsons"),
    lines: z.array(z.string()).min(2),
    distractors: z.array(z.string()).default([]),
    setup: z.string().optional(),
    checks: z.array(Check).default([]),
  })
  .strict();
export const CritiqueChartItem = z
  .object({
    ...itemBase,
    type: z.literal("critique_chart"),
    figure: Figure,
    problems: z.array(Choice).min(2),
    fix_item: z.string().optional(),
  })
  .strict();
export const SqlItem = z
  .object({
    ...itemBase,
    type: z.literal("sql"),
    schema_datasets: z.array(z.string()).min(1),
    starter: z.string().default(""),
    solution_sql: z.string(),
    solution_r: z.string().optional(),
    solution_python: z.string().optional(),
    options: CompareOptions.optional(),
    checks: z.array(Check).default([]),
  })
  .strict();
export const ExplainItem = z
  .object({
    ...itemBase,
    type: z.literal("explain"),
    question: z.string(),
    model_answer: z.string(),
    key_points: z.array(z.string()).min(1),
  })
  .strict();

/* ------------------------------------------------------------------ */
/* Database items (sandboxes)                                          */
/* ------------------------------------------------------------------ */

export const DB_SANDBOXES = ["sql", "relalg", "normalization", "mongo", "redis", "rowkey", "mapreduce", "pregel", "distributed"] as const;
export const DbSandbox = z.enum(DB_SANDBOXES);
export type DbSandbox = z.infer<typeof DbSandbox>;

export const NORM_QUESTIONS = [
  "closure",
  "candidate_keys",
  "highest_normal_form",
  "minimal_cover",
  "lossless",
  "dependency_preserving",
  "bcnf_decomposition",
  "3nf_synthesis",
] as const;

/** Options for comparing documents, replies and outputs of the NoSQL sandboxes. */
export const DocOptions = z
  .object({ ignore_order: z.boolean().optional(), tolerance: z.number().min(0).optional(), ignore_fields: z.array(z.string()).optional() })
  .strict();

export const DbCheck = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("sql_result"), query: z.string().optional(), options: CompareOptions.optional(), ...checkBase }).strict(),
  z.object({ kind: z.literal("sql_error"), statement: z.string(), message: z.string().optional(), ...checkBase }).strict(),
  z.object({ kind: z.literal("sql_ok"), statement: z.string(), message: z.string().optional(), ...checkBase }).strict(),
  z.object({ kind: z.literal("relalg_result"), ...checkBase }).strict(),
  z.object({ kind: z.literal("mongo_result"), query: z.string().optional(), options: DocOptions.optional(), ...checkBase }).strict(),
  z.object({ kind: z.literal("mongo_state"), collection: z.string(), options: DocOptions.optional(), ...checkBase }).strict(),
  z.object({ kind: z.literal("mongo_index"), collection: z.string(), key: z.record(z.string(), z.union([z.number(), z.string()])), unique: z.boolean().optional(), ...checkBase }).strict(),
  z.object({ kind: z.literal("redis_last"), options: DocOptions.optional(), ...checkBase }).strict(),
  z.object({ kind: z.literal("redis_query"), command: z.string(), options: DocOptions.optional(), ...checkBase }).strict(),
  z.object({ kind: z.literal("rowkey_scans"), queries: z.array(z.string()).optional(), max_overscan: z.number().min(1).optional(), max_scans: z.number().int().min(1).optional(), ...checkBase }).strict(),
  z.object({ kind: z.literal("rowkey_spread"), min_regions: z.number().int().min(1), ...checkBase }).strict(),
  z.object({ kind: z.literal("mr_output"), options: DocOptions.optional(), ...checkBase }).strict(),
  z.object({ kind: z.literal("mr_shuffle_max"), value: z.number().int().min(0), ...checkBase }).strict(),
  z.object({ kind: z.literal("mr_total_order"), ...checkBase }).strict(),
  z.object({ kind: z.literal("pregel_result"), options: DocOptions.optional(), ...checkBase }).strict(),
  z.object({ kind: z.literal("pregel_supersteps_max"), value: z.number().int().min(1), ...checkBase }).strict(),
  z.object({ kind: z.literal("pregel_messages_max"), value: z.number().int().min(0), ...checkBase }).strict(),
  z.object({ kind: z.literal("code_uses"), pattern: z.string(), message: z.string(), ...checkBase }).strict(),
  z.object({ kind: z.literal("code_avoids"), pattern: z.string(), message: z.string(), ...checkBase }).strict(),
]);
export type DbCheck = z.infer<typeof DbCheck>;

/** A generated-problem item: either a named preset or explicit ranges. */
export const DbGenerator = z
  .object({
    preset: z.string().optional(),
    attributes: z.tuple([z.number().int().min(2), z.number().int().max(10)]).optional(),
    fds: z.tuple([z.number().int().min(1), z.number().int().max(12)]).optional(),
    max_lhs: z.number().int().min(1).max(4).optional(),
    max_rhs: z.number().int().min(1).max(4).optional(),
    ask: z.array(z.enum(NORM_QUESTIONS)).min(1).optional(),
  })
  .strict();
export type DbGenerator = z.infer<typeof DbGenerator>;

export const DbItem = z
  .object({
    id,
    title: z.string().min(3),
    type: z.literal("db"),
    sandbox: DbSandbox,
    language: Language.default("sql"),
    module: z.string(),
    skills: z.array(z.string()).min(1),
    tracks: z.array(TrackId).min(1).default(["A"]),
    difficulty: z.number().int().min(1).max(5),
    estimated_minutes: z.number().positive().max(60).default(5),
    packages: z.array(z.string()).default([]),
    datasets: z.array(z.string()).default([]),
    sources: Sources.optional(),
    prompt: z.string().default(""),
    hints: z.array(z.string()).default([]),
    explanation: z.string().default(""),
    pitfalls: z.array(z.string()).default([]),
    beyond_course: z.boolean().default(false),
    interview: z.boolean().default(false),
    tags: z.array(z.string()).default([]),
    other_language: z.object({ r: z.string().optional(), python: z.string().optional(), sql: z.string().optional() }).strict().optional(),
    /** Path under content/db/fixtures. */
    fixture: z.string().optional(),
    starter: z.string().default(""),
    /** Reference answer for non-SQL sandboxes (an algebra expression, a command list...). */
    solution: z.string().optional(),
    solution_sql: z.string().optional(),
    starter_python: z.string().optional(),
    solution_python: z.string().optional(),
    generator: DbGenerator.optional(),
    checks: z.array(DbCheck).default([]),
    /** Other sandboxes in which the same question makes sense (for example relalg for a division query). */
    alternatives: z.array(DbSandbox).optional(),
    dialect_note: z.string().optional(),
  })
  .strict();
export type DbItemT = z.infer<typeof DbItem>;

export const Item = z.discriminatedUnion("type", [
  WriteItem,
  FixItem,
  RecreateChartItem,
  TranslateItem,
  PredictItem,
  ChooseItem,
  InterpretItem,
  ParsonsItem,
  CritiqueChartItem,
  SqlItem,
  ExplainItem,
  DbItem,
]);
export type Item = z.infer<typeof Item>;
export type CodeItem = z.infer<typeof WriteItem> | z.infer<typeof FixItem> | z.infer<typeof RecreateChartItem>;
export type TranslateItemT = z.infer<typeof TranslateItem>;
export type PredictItemT = z.infer<typeof PredictItem>;
export type ChoiceItem = z.infer<typeof ChooseItem> | z.infer<typeof InterpretItem>;
export type ParsonsItemT = z.infer<typeof ParsonsItem>;
export type CritiqueItemT = z.infer<typeof CritiqueChartItem>;
export type SqlItemT = z.infer<typeof SqlItem>;
export type ExplainItemT = z.infer<typeof ExplainItem>;

export function isCodeItem(item: Item): item is CodeItem {
  return item.type === "write" || item.type === "fix" || item.type === "recreate_chart";
}

/* ------------------------------------------------------------------ */
/* Cards                                                               */
/* ------------------------------------------------------------------ */

export const Card = z
  .object({
    id,
    front: z.string(),
    back: z.string(),
    code_r: z.string().optional(),
    code_python: z.string().optional(),
    code_sql: z.string().optional(),
    skills: z.array(z.string()).min(1),
    tracks: z.array(TrackId).default(["A"]),
    beyond_course: z.boolean().default(false),
    interview: z.boolean().default(false),
  })
  .strict();
export type Card = z.infer<typeof Card> & { module: string };

export const CardFile = z.object({ module: z.string(), cards: z.array(Card).min(1) }).strict();

/* ------------------------------------------------------------------ */
/* Curriculum and goals                                                */
/* ------------------------------------------------------------------ */

export const Skill = z
  .object({
    id: z.string().regex(/^[a-z0-9_]+(\.[a-z0-9_]+)+$/, "skill ids look like area.name"),
    title: z.string(),
    prereqs: z.array(z.string()).default([]),
    summary: z.string(),
    r: z.string().optional(),
    python: z.string().optional(),
    pitfalls: z.array(z.string()).default([]),
    sources: Sources.optional(),
  })
  .strict();
export type Skill = z.infer<typeof Skill> & { module: string };

export const ModuleGroup = z.enum(["foundations", "processing", "visualization", "statistics", "thinking", "databases"]);
export const Module = z
  .object({
    id: z.string().regex(/^([FDVST]|DB)\d{1,2}$/),
    title: z.string(),
    group: ModuleGroup,
    description: z.string(),
    tracks: z.array(TrackId).min(1),
    status: z.enum(["planned", "in_progress", "complete"]).default("planned"),
    beyond_course: z.boolean().default(false),
    local_only: z.boolean().default(false),
    sources: Sources.optional(),
    skills: z.array(Skill).default([]),
  })
  .strict();
export type Module = z.infer<typeof Module>;

const Course = z
  .object({
    title: z.string(),
    lectures: z.array(z.object({ id: z.string(), title: z.string(), modules: z.array(z.string()) }).strict()),
  })
  .strict();

export const Curriculum = z
  .object({
    tracks: z.array(z.object({ id: TrackId, title: z.string(), goal: z.string() }).strict()).length(4),
    course: Course,
    /** Further courses mapped to modules (for example the Advanced Databases chapters). */
    other_courses: z.array(Course.extend({ id: z.string() })).default([]),
    books: z
      .object({
        r4ds: z.array(z.object({ n: z.number(), title: z.string(), modules: z.array(z.string()) }).strict()),
        pda: z.array(z.object({ n: z.union([z.number(), z.string()]), title: z.string(), modules: z.array(z.string()) }).strict()),
      })
      .strict(),
    modules: z.array(Module),
  })
  .strict();
export type Curriculum = z.infer<typeof Curriculum>;

export const Milestone = z
  .object({
    id,
    title: z.string(),
    description: z.string().optional(),
    target: z.string().optional(),
    criteria: z
      .object({
        kind: z.enum(["modules_mastered", "labs_done", "projects_done", "items_solved", "manual"]),
        modules: z.array(z.string()).optional(),
        count: z.number().int().positive().optional(),
      })
      .strict(),
  })
  .strict();
export type Milestone = z.infer<typeof Milestone>;

export const Goals = z
  .object({
    weekly_targets: z
      .object({ drill_minutes: z.number(), labs: z.number(), project_hours: z.number() })
      .strict(),
    tracks: z.array(
      z
        .object({
          id: TrackId,
          title: z.string(),
          why: z.string(),
          modules: z.array(z.string()),
          milestones: z.array(Milestone),
        })
        .strict(),
    ),
  })
  .strict();
export type Goals = z.infer<typeof Goals>;

/* ------------------------------------------------------------------ */
/* Labs                                                                */
/* ------------------------------------------------------------------ */

export const CodeVariant = z
  .object({ starter: z.string().default(""), solution: z.string(), checks: z.array(Check).min(1) })
  .strict();
export type CodeVariant = z.infer<typeof CodeVariant>;

export const LabCodeStep = z
  .object({
    id,
    type: z.literal("code").default("code"),
    title: z.string(),
    task: z.string(),
    hints: z.array(z.string()).default([]),
    explanation: z.string().optional(),
    starter: z.string().optional(),
    solution: z.string().optional(),
    checks: z.array(Check).optional(),
    r: CodeVariant.optional(),
    python: CodeVariant.optional(),
  })
  .strict();
export const LabQuestionStep = z
  .object({
    id,
    type: z.enum(["interpret", "choose"]),
    title: z.string().optional(),
    question: z.string(),
    choices: z.array(Choice).min(2),
  })
  .strict();
export const LabStep = z.union([LabQuestionStep, LabCodeStep]);
export type LabStepRaw = z.infer<typeof LabStep>;

export const Lab = z
  .object({
    id,
    title: z.string(),
    usecase: z.string(),
    language: z.enum(["r", "python", "both"]),
    tracks: z.array(TrackId).min(1),
    modules: z.array(z.string()).min(1),
    skills: z.array(z.string()).default([]),
    estimated_minutes: z.number().positive(),
    datasets: z.array(z.string()).min(1),
    packages: z.object({ r: z.array(z.string()).default([]), python: z.array(z.string()).default([]) }).strict().or(z.array(z.string())),
    context: z.string(),
    steps: z.array(LabStep).min(3),
    conclusion_prompt: z.string(),
    model_conclusion: z.string(),
    beyond_course: z.boolean().default(false),
  })
  .strict();
export type LabRaw = z.infer<typeof Lab>;

/* ------------------------------------------------------------------ */
/* Projects, use cases, gallery, rosetta, ecosystem                    */
/* ------------------------------------------------------------------ */

export const PROJECT_TOOLS = ["python", "uv", "r", "renv", "quarto", "docker"] as const;
export type ProjectTool = (typeof PROJECT_TOOLS)[number];

export const Project = z
  .object({
    id,
    title: z.string(),
    usecase: z.string(),
    language: CodeLanguage,
    tracks: z.array(TrackId).min(1),
    modules: z.array(z.string()).default([]),
    skills: z.array(z.string()).min(1),
    estimated_hours: z.number().positive(),
    /** Tools the pack needs on the learner's machine; validated against the pack's files. */
    requires: z.array(z.enum(PROJECT_TOOLS)).min(1),
    summary: z.string(),
    deliverables: z.array(z.string()).min(1),
    milestones: z.array(z.object({ id, title: z.string(), description: z.string() }).strict()).min(2),
    rubric: z.array(z.object({ criterion: z.string(), excellent: z.string(), adequate: z.string() }).strict()).min(3),
  })
  .strict();
export type Project = z.infer<typeof Project>;

export const UseCase = z
  .object({
    id,
    title: z.string(),
    story: z.string(),
    stakeholder: z.string(),
    decision: z.string(),
    questions: z.array(z.string()).min(2),
    datasets: z.array(z.string()).default([]),
    license_notes: z.string(),
    skills: z.array(z.string()).default([]),
    tracks: z.array(TrackId).min(1),
    labs: z.array(z.string()).default([]),
    projects: z.array(z.string()).default([]),
  })
  .strict();
export type UseCase = z.infer<typeof UseCase>;

export const QUESTION_TYPES = [
  "distribution",
  "comparison",
  "relationship",
  "composition",
  "change_over_time",
  "ranking",
  "geography",
  "uncertainty",
] as const;

export const GalleryEntry = z
  .object({
    id,
    title: z.string(),
    verdict: z.enum(["good", "bad"]),
    question_type: z.enum(QUESTION_TYPES),
    chart_type: z.string(),
    language: CodeLanguage,
    packages: z.array(z.string()).default([]),
    datasets: z.array(z.string()).default([]),
    code: z.string(),
    alt: z.string(),
    explanation: z.string(),
    problems: z.array(z.string()).default([]),
    fix_code: z.string().optional(),
  })
  .strict();
export type GalleryEntry = z.infer<typeof GalleryEntry>;

export const RosettaRow = z
  .object({
    id,
    category: z.string(),
    task: z.string(),
    r: z.string(),
    python: z.string(),
    sql: z.string().optional(),
    notes: z.string().optional(),
    exercises: z.array(z.string()).default([]),
  })
  .strict();
export type RosettaRow = z.infer<typeof RosettaRow>;
export const Rosetta = z.object({ rows: z.array(RosettaRow) }).strict();

export const EcosystemEntry = z
  .object({
    id,
    tool: z.string(),
    category: z.string(),
    languages: z.array(z.enum(["r", "python", "both", "sql", "other"])).min(1),
    reviewed: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    equivalent: z.string(),
    url: z.string().url(),
    beyond_course: z.boolean().default(true),
    body: z.string(),
  })
  .strict();
export type EcosystemEntry = z.infer<typeof EcosystemEntry>;

/* ------------------------------------------------------------------ */
/* Data manifest                                                       */
/* ------------------------------------------------------------------ */

export const ManifestEntry = z
  .object({
    name: id,
    title: z.string(),
    description: z.string(),
    source_url: z.union([z.string().url(), z.string().regex(/^scripts\/data\/[\w-]+\.py$/)]),
    license: z.string().min(2),
    license_url: z.string().url().optional(),
    attribution: z.string(),
    retrieved: z.string(),
    processing: z.array(z.string()),
    synthetic: z.boolean().default(false),
    bundled: z.boolean(),
    full_local_only: z.boolean(),
    files: z.array(
      z
        .object({
          path: z.string(),
          rows: z.number().int().nonnegative().optional(),
          columns: z.array(z.object({ name: z.string(), type: z.string() }).strict()).optional(),
          bytes: z.number().int().nonnegative(),
        })
        .strict(),
    ),
  })
  .strict();
export type ManifestEntry = z.infer<typeof ManifestEntry>;
export const Manifest = z.object({ generated: z.string(), datasets: z.array(ManifestEntry) }).strict();
export type Manifest = z.infer<typeof Manifest>;
