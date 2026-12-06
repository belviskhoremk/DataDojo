import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getContent } from "../content";
import type { LabCodeStep, LabQuestionStep, LabT } from "../content/parse";
import { CodeEditor } from "../components/CodeEditor";
import { ChoiceList, CodeBlock } from "../components/ItemParts";
import { Markdown } from "../components/Markdown";
import { ChecksList, OutputPanel } from "../components/Output";
import { RuntimeStatus } from "../components/RuntimeStatus";
import { Empty, LangBadge, PageHeader, ProgressBar, TrackBadge } from "../components/ui";
import { gradeChoices, type GradeResult } from "../grading/grade";
import type { ExecResult } from "../runtimes/protocol";
import { runner } from "../runtimes/runner";
import { labCards } from "../lib/lab-cards";
import { db, type LabProgress } from "../store/db";

type Lang = "r" | "python";

export function LabPage() {
  const { id } = useParams();
  const lab = getContent().byId.lab.get(id ?? "");
  const [lang, setLang] = useState<Lang | null>(null);
  useEffect(() => {
    if (lab) setLang(lab.languages[0]);
  }, [lab]);
  if (!lab) return <Empty>Unknown lab.</Empty>;
  if (!lang) return null;
  return <LabRunner key={`${lab.id}:${lang}`} lab={lab} lang={lang} setLang={setLang} />;
}

function LabRunner({ lab, lang, setLang }: { lab: LabT; lang: Lang; setLang: (l: Lang) => void }) {
  const c = getContent();
  const key = `${lab.id}:${lang}`;
  const prog = useLiveQuery(() => db.labs.get(key), [key]);
  const ran = useRef(new Set<string>());
  const [showModel, setShowModel] = useState(false);
  const usecase = c.usecases.find((u) => u.id === lab.usecase);

  useEffect(() => {
    db.labs.get(key).then((p) => {
      if (!p) db.labs.put({ key, labId: lab.id, language: lang, code: {}, passed: {}, answers: {}, conclusion: "", startedAt: Date.now() });
    });
    runner.warm(lang, lab.packages[lang]);
  }, [key, lab, lang]);

  const save = (patch: Partial<LabProgress>) => db.labs.update(key, patch);

  /** Re-runs passed earlier steps after a reload, so later steps find their objects. */
  const replayBefore = async (index: number) => {
    const p = await db.labs.get(key);
    for (let i = 0; i < index; i++) {
      const st = lab.steps[i];
      if (st.type !== "code" || ran.current.has(st.id)) continue;
      const code = p?.passed[st.id] ? p.code[st.id] : st.variants[lang]?.solution;
      if (code) {
        await runner.gradeLab(lab, lang, i, code).catch(() => undefined);
        ran.current.add(st.id);
      }
    }
  };

  const steps = lab.steps;
  const passedCount = steps.filter((s) => prog?.passed[s.id]).length;
  const allPassed = passedCount === steps.length;
  const [cardsAdded, setCardsAdded] = useState<number | null>(null);
  const complete = async () => {
    await save({ completedAt: Date.now(), minutes: Math.round((Date.now() - (prog?.startedAt ?? Date.now())) / 60000) });
    await db.attempts.add({
      itemId: lab.id,
      kind: "lab",
      timestamp: Date.now(),
      language: lang,
      skills: lab.skills,
      passed: true,
      hintsUsed: 0,
      retries: 0,
      solutionViewed: false,
      durationMs: Date.now() - (prog?.startedAt ?? Date.now()),
      outcome: "solved",
      answer: prog?.conclusion,
    });
    // Keep what the lab taught: its judgement questions and your conclusion become cards (edits are kept).
    const cards = labCards(lab, prog?.conclusion ?? "", Date.now());
    const existing = new Set((await db.myCards.bulkGet(cards.map((k) => k.id))).filter(Boolean).map((k) => k!.id));
    const fresh = cards.filter((k) => !existing.has(k.id));
    if (fresh.length) await db.myCards.bulkAdd(fresh);
    setCardsAdded(fresh.length);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title={lab.title}
        subtitle={
          <span className="flex flex-wrap items-center gap-1">
            {lab.tracks.map((t) => (
              <TrackBadge key={t} id={t} />
            ))}
            <span className="chip">{lab.estimated_minutes} min</span>
            {usecase && (
              <Link className="chip hover:underline" to={`/usecases#${usecase.id}`}>
                {usecase.title}
              </Link>
            )}
          </span>
        }
        actions={
          <>
            {lab.languages.length > 1 &&
              lab.languages.map((l) => (
                <button key={l} className={`btn ${lang === l ? "btn-primary" : ""}`} onClick={() => setLang(l)}>
                  {l === "r" ? "R version" : "Python version"}
                </button>
              ))}
            {lab.languages.length === 1 && <LangBadge lang={lang} />}
            <RuntimeStatus language={lang} />
          </>
        }
      />
      <ProgressBar value={passedCount / steps.length} label="Lab progress" />
      <section className="panel p-4">
        <h2 className="h-section mb-1">The question</h2>
        <Markdown text={lab.context} />
        <div className="muted mt-2 text-xs">
          Data: {lab.datasets.map((d) => `/data/${d}/`).join(", ")}. The whole lab shares one {lang === "r" ? "R" : "Python"} session, so later steps build on earlier ones.
        </div>
      </section>

      {steps.map((st, i) => {
        const prevDone = steps.slice(0, i).every((s) => prog?.passed[s.id]);
        return st.type === "code" ? (
          <CodeStep
            key={st.id}
            lab={lab}
            lang={lang}
            step={st}
            index={i}
            unlocked={prevDone}
            prog={prog}
            onReplay={() => replayBefore(i)}
            onRan={() => ran.current.add(st.id)}
            save={save}
          />
        ) : (
          <QuestionStep key={st.id} step={st} index={i} unlocked={prevDone} prog={prog} save={save} />
        );
      })}

      <section className="panel space-y-3 p-4">
        <h2 className="font-semibold">Conclusion</h2>
        <Markdown text={lab.conclusion_prompt} />
        <textarea
          className="input min-h-32"
          value={prog?.conclusion ?? ""}
          onChange={(e) => save({ conclusion: e.target.value })}
          aria-label="Your conclusion"
          disabled={!allPassed}
          placeholder={allPassed ? "Write for the stakeholder, not for a data scientist." : "Finish the steps first."}
        />
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={() => setShowModel(true)} disabled={!allPassed || !(prog?.conclusion ?? "").trim()}>
            Compare with a model conclusion
          </button>
          <button className="btn btn-primary" onClick={complete} disabled={!allPassed || !(prog?.conclusion ?? "").trim() || !!prog?.completedAt}>
            {prog?.completedAt ? "Lab completed" : "Mark lab as completed"}
          </button>
        </div>
        {cardsAdded !== null && (
          <p className="muted text-sm" role="status">
            {cardsAdded
              ? `${cardsAdded} cards from this lab were added to your deck (its questions and your conclusion), so you will review what you learned.`
              : "This lab's cards are already in your deck."}{" "}
            <Link to="/cards" className="text-[var(--accent)] underline">
              Your cards
            </Link>
          </p>
        )}
        {showModel && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-3">
            <h3 className="h-section mb-1">Model conclusion</h3>
            <Markdown text={lab.model_conclusion} />
          </div>
        )}
      </section>
    </div>
  );
}

function StepShell({ index, title, done, unlocked, children }: { index: number; title: string; done: boolean; unlocked: boolean; children: React.ReactNode }) {
  return (
    <section className={`panel space-y-3 p-4 ${unlocked ? "" : "opacity-60"}`} aria-labelledby={`step-${index}`}>
      <h2 id={`step-${index}`} className="flex items-center gap-2 font-semibold">
        <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${done ? "bg-[var(--ok)] text-white" : "bg-[var(--panel-2)]"}`} aria-hidden>
          {done ? "✓" : index + 1}
        </span>
        {title}
        {done && <span className="sr-only">(done)</span>}
      </h2>
      {children}
    </section>
  );
}

function CodeStep({
  lab,
  lang,
  step,
  index,
  unlocked,
  prog,
  onReplay,
  onRan,
  save,
}: {
  lab: LabT;
  lang: Lang;
  step: LabCodeStep;
  index: number;
  unlocked: boolean;
  prog: LabProgress | undefined;
  onReplay: () => Promise<void>;
  onRan: () => void;
  save: (p: Partial<LabProgress>) => Promise<unknown>;
}) {
  const variant = step.variants[lang];
  const [code, setCode] = useState<string>(prog?.code[step.id] ?? variant?.starter ?? "");
  const [result, setResult] = useState<ExecResult | null>(null);
  const [grade, setGrade] = useState<GradeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [hints, setHints] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const done = !!prog?.passed[step.id];
  useEffect(() => {
    if (prog?.code[step.id] !== undefined && code === (variant?.starter ?? "")) setCode(prog.code[step.id]);
    // Restore once when progress loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prog?.key]);
  useEffect(() => {
    const t = setTimeout(() => prog && code !== prog.code[step.id] && save({ code: { ...prog.code, [step.id]: code } }), 600);
    return () => clearTimeout(t);
  }, [code, prog, step.id, save]);
  if (!variant) return null;

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await onReplay();
      setResult(await runner.runLab(lab, lang, code));
      onRan();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const check = async () => {
    setBusy(true);
    setError(null);
    try {
      await onReplay();
      const g = await runner.gradeLab(lab, lang, index, code);
      onRan();
      setGrade(g);
      setResult(g.run);
      if (g.passed && prog) {
        await save({ passed: { ...prog.passed, [step.id]: true }, code: { ...prog.code, [step.id]: code } });
        await db.attempts.add({
          itemId: `${lab.id}/${step.id}`,
          kind: "lab_step",
          timestamp: Date.now(),
          language: lang,
          skills: lab.skills,
          code,
          checks: g.checks,
          passed: true,
          hintsUsed: hints,
          retries: 0,
          solutionViewed: false,
          durationMs: 0,
          outcome: hints ? "solved_with_help" : "solved",
        });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const useSolution = async () => {
    if (!confirm("Load the reference code for this step? You can still run and check it.")) return;
    setCode(variant.solution);
  };

  return (
    <StepShell index={index} title={step.title} done={done} unlocked={unlocked}>
      <Markdown text={step.task} />
      {!unlocked ? (
        <p className="muted text-sm">Pass the earlier steps first.</p>
      ) : (
        <>
          <CodeEditor value={code} onChange={setCode} language={lang} onRun={run} onSubmit={check} minHeight={140} label={`Code for step ${index + 1}`} />
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn" onClick={run} disabled={busy}>
              Run <span className="kbd">Ctrl+Enter</span>
            </button>
            <button className="btn btn-primary" onClick={check} disabled={busy} data-testid={`check-${step.id}`}>
              {busy ? "Working..." : "Check"} <span className="kbd">Ctrl+Shift+Enter</span>
            </button>
            {hints < step.hints.length && (
              <button className="btn btn-ghost" onClick={() => setHints((h) => h + 1)}>
                Hint {hints + 1}
              </button>
            )}
            <button className="btn btn-ghost" onClick={useSolution}>
              Load reference code
            </button>
          </div>
          {step.hints.slice(0, hints).map((h, i) => (
            <div key={i} className="rounded-lg border border-[var(--warn)] bg-[var(--warn-soft)] p-2 text-sm">
              <Markdown text={h} />
            </div>
          ))}
          {error && <div className="text-sm text-[var(--bad)]" role="alert">{error}</div>}
          {(result || busy) && (
            <div className="rounded-lg border border-[var(--border)]">
              <OutputPanel result={result} running={busy} />
            </div>
          )}
          {grade && <ChecksList checks={grade.checks} />}
          {done && step.explanation && (
            <div className="rounded-lg bg-[var(--panel-2)] p-3 text-sm">
              <Markdown text={step.explanation} />
            </div>
          )}
          {done && (
            <details className="text-sm">
              <summary className="cursor-pointer">Reference code</summary>
              <CodeBlock code={variant.solution} language={lang} />
            </details>
          )}
        </>
      )}
    </StepShell>
  );
}

function QuestionStep({
  step,
  index,
  unlocked,
  prog,
  save,
}: {
  step: LabQuestionStep;
  index: number;
  unlocked: boolean;
  prog: LabProgress | undefined;
  save: (p: Partial<LabProgress>) => Promise<unknown>;
}) {
  const [selected, setSelected] = useState<number[]>(prog?.answers[step.id] ?? []);
  const answered = prog?.answers[step.id] !== undefined;
  const submit = async () => {
    if (!prog) return;
    await save({ answers: { ...prog.answers, [step.id]: selected }, passed: { ...prog.passed, [step.id]: true } });
  };
  const correct = answered && gradeChoices(prog!.answers[step.id], step.choices);
  return (
    <StepShell index={index} title={step.title ?? "Interpret"} done={answered} unlocked={unlocked}>
      <Markdown text={step.question} />
      {unlocked ? (
        <>
          <ChoiceList name={step.id} choices={step.choices} selected={answered ? prog!.answers[step.id] : selected} onChange={setSelected} revealed={answered} />
          {!answered ? (
            <button className="btn btn-primary" onClick={submit} disabled={!selected.length}>
              Answer
            </button>
          ) : (
            <div className="text-sm font-medium">{correct ? "Correct." : "Read the explanations above, then continue."}</div>
          )}
        </>
      ) : (
        <p className="muted text-sm">Pass the earlier steps first.</p>
      )}
    </StepShell>
  );
}
