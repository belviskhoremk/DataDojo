import { useState } from "react";
import { getContent } from "../content";
import { CodeBlock, RenderedFigure } from "../components/ItemParts";
import { Markdown } from "../components/Markdown";
import { Empty, LangBadge, PageHeader } from "../components/ui";
import { ItemList } from "./Learn";
import { useProgress } from "../lib/progress";
import { QUESTION_TYPES } from "../content/schemas";

const CHOOSER: Record<(typeof QUESTION_TYPES)[number], { question: string; charts: string[]; avoid: string }> = {
  distribution: {
    question: "How are the values of one variable spread out?",
    charts: ["Histogram (choose the bin width on purpose)", "Density curve", "Box plot or violin to compare groups", "ECDF when you care about quantiles"],
    avoid: "A bar chart of the mean: it hides spread, skew and outliers.",
  },
  comparison: {
    question: "How do groups differ on a quantity?",
    charts: ["Bar chart starting at zero for counts and totals", "Dot plot for means or medians", "Box plots or strip plots when spread matters"],
    avoid: "Pie charts with many slices, 3D bars, bars that do not start at zero.",
  },
  relationship: {
    question: "How does one numeric variable move with another?",
    charts: ["Scatter plot (add transparency for many points)", "Scatter with a smoother to show the trend", "Hexbin or 2D density for very many points"],
    avoid: "Connecting points with lines when the x axis is not ordered.",
  },
  composition: {
    question: "What are the parts of a whole?",
    charts: ["Stacked bar (few parts)", "100% stacked bar to compare shares across groups", "Waffle chart or simple table for a single whole"],
    avoid: "Donuts and pies with more than three or four slices; stacked areas with many layers.",
  },
  change_over_time: {
    question: "How does something evolve over time?",
    charts: ["Line chart with time on x", "Small multiples for many series", "Highlight one series against grey context"],
    avoid: "Dual y axes, unevenly spaced time drawn as evenly spaced categories.",
  },
  ranking: {
    question: "Which items are largest or smallest?",
    charts: ["Sorted horizontal bar chart", "Lollipop chart", "Slope chart for rank changes between two moments"],
    avoid: "Alphabetical order: sort by the value.",
  },
  geography: {
    question: "How does a quantity vary across places?",
    charts: ["Choropleth for rates (never raw counts of unequal areas)", "Proportional symbols for counts", "A plain sorted bar chart is often clearer"],
    avoid: "Choropleths of raw totals, which mostly show where people live.",
  },
  uncertainty: {
    question: "How sure are we about an estimate?",
    charts: ["Point estimate with confidence interval", "Error bars with the interval type stated", "Gradient or quantile dot plots for forecasts"],
    avoid: "Bars of means without intervals; unlabelled error bars (SD? SE? 95% CI?).",
  },
};

export function VizStudioPage() {
  const c = getContent();
  const progress = useProgress();
  const [tab, setTab] = useState<"chooser" | "gallery" | "practice">("chooser");
  const [qt, setQt] = useState<string>("all");
  const [verdict, setVerdict] = useState<string>("all");
  const gallery = c.gallery.filter((g) => (qt === "all" || g.question_type === qt) && (verdict === "all" || g.verdict === verdict));
  const practice = c.items.filter((i) => i.type === "recreate_chart" || i.type === "critique_chart" || (i.module.startsWith("V") && (i.type === "choose" || i.type === "interpret")));
  return (
    <div className="space-y-6">
      <PageHeader
        title="Visualization studio"
        subtitle="Choose the chart from the question, learn from good and bad examples, then recreate and critique."
        actions={
          <div className="flex gap-1" role="tablist">
            {(["chooser", "gallery", "practice"] as const).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} className={`btn ${tab === t ? "btn-primary" : ""}`} onClick={() => setTab(t)}>
                {t === "chooser" ? "Chart chooser" : t === "gallery" ? `Gallery (${c.gallery.length})` : `Practice (${practice.length})`}
              </button>
            ))}
          </div>
        }
      />
      {tab === "chooser" && (
        <div className="grid gap-4 md:grid-cols-2">
          {QUESTION_TYPES.map((q) => (
            <section key={q} className="panel space-y-2 p-4">
              <h2 className="font-semibold first-letter:uppercase">{q.replace(/_/g, " ")}</h2>
              <p className="muted text-sm">{CHOOSER[q].question}</p>
              <ul className="list-disc pl-5 text-sm">
                {CHOOSER[q].charts.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              <p className="text-sm">
                <strong>Avoid:</strong> {CHOOSER[q].avoid}
              </p>
              <button className="text-sm text-[var(--accent)] underline" onClick={() => (setQt(q), setTab("gallery"))}>
                See examples
              </button>
            </section>
          ))}
        </div>
      )}
      {tab === "gallery" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <select className="input w-auto" value={qt} onChange={(e) => setQt(e.target.value)} aria-label="Question type">
              <option value="all">All questions</option>
              {QUESTION_TYPES.map((q) => (
                <option key={q} value={q}>
                  {q.replace(/_/g, " ")}
                </option>
              ))}
            </select>
            <select className="input w-auto" value={verdict} onChange={(e) => setVerdict(e.target.value)} aria-label="Good or bad">
              <option value="all">Good and bad</option>
              <option value="good">Good examples</option>
              <option value="bad">Bad examples</option>
            </select>
          </div>
          {!gallery.length && <Empty>No examples for this filter.</Empty>}
          <div className="grid gap-4 lg:grid-cols-2">
            {gallery.map((g) => (
              <article key={g.id} className="panel space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-1">
                  <span className={`chip font-semibold ${g.verdict === "good" ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>{g.verdict === "good" ? "Good" : "Bad"}</span>
                  <span className="chip">{g.question_type.replace(/_/g, " ")}</span>
                  <span className="chip">{g.chart_type}</span>
                  <LangBadge lang={g.language} />
                </div>
                <h2 className="font-semibold">{g.title}</h2>
                <RenderedFigure language={g.language} code={g.code} alt={g.alt} packages={g.packages} datasets={g.datasets} onDemand />
                <Markdown text={g.explanation} />
                {g.problems.length > 0 && (
                  <ul className="list-disc pl-5 text-sm">
                    {g.problems.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                )}
                {g.fix_code && (
                  <details className="group">
                    <summary className="cursor-pointer text-sm font-medium">See the better version</summary>
                    <div className="mt-2 space-y-2">
                      <RenderedFigure language={g.language} code={g.fix_code} alt={`Improved version: ${g.title}`} packages={g.packages} datasets={g.datasets} onDemand />
                      <CodeBlock code={g.fix_code} language={g.language} />
                    </div>
                  </details>
                )}
                <details>
                  <summary className="cursor-pointer text-sm">Code</summary>
                  <div className="mt-2">
                    <CodeBlock code={g.code} language={g.language} />
                  </div>
                </details>
              </article>
            ))}
          </div>
        </div>
      )}
      {tab === "practice" && <ItemList items={practice} solved={progress?.solvedItems} />}
    </div>
  );
}
