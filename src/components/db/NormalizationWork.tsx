import { formatFD, formatSet } from "../../sandboxes/normalization/fd";
import type { Problem, Question } from "../../sandboxes/normalization/generator";
import { modelAnswer, QUESTION_LABELS, type UserAnswers } from "../../sandboxes/normalization/grade";

const HELP: Record<Question, string> = {
  closure: "List the attributes, for example ABD.",
  candidate_keys: "Separate keys with semicolons, for example AB; CD.",
  highest_normal_form: "",
  minimal_cover: "One FD per line or separated by semicolons, for example A -> B; CD -> E.",
  lossless: "",
  dependency_preserving: "",
  bcnf_decomposition: "One relation per line or separated by semicolons, for example AB; BCD.",
  "3nf_synthesis": "One relation per line or separated by semicolons, for example AB; BCD.",
};

/** Shows a generated schema with its FDs and one answer field per question. */
export function NormalizationWork({
  problem,
  answers,
  onChange,
  disabled,
  showModel,
}: {
  problem: Problem;
  answers: UserAnswers;
  onChange: (q: Question, v: string) => void;
  disabled: boolean;
  showModel: boolean;
}) {
  const attrs = problem.attrs;
  return (
    <div className="space-y-4">
      <section className="panel space-y-2 p-4" aria-label="Problem">
        <div className="font-mono text-sm">
          R({attrs.join(", ")})
        </div>
        <ul className="space-y-0.5 font-mono text-sm">
          {problem.fds.map((f, i) => (
            <li key={i}>{formatFD(f)}</li>
          ))}
        </ul>
        <div className="muted text-xs">Problem #{problem.seed}. Values are atomic, so the relation is at least in 1NF.</div>
      </section>
      {problem.ask.map((q) => {
        const id = `norm-${q}`;
        const label =
          q === "closure"
            ? `Closure of ${formatSet(problem.closureOf)}`
            : q === "lossless" || q === "dependency_preserving"
              ? `${QUESTION_LABELS[q]}: is the decomposition ${problem.decomposition.map(formatSet).join(", ")} ${q === "lossless" ? "lossless" : "dependency preserving"}?`
              : QUESTION_LABELS[q];
        const value = answers[q] ?? "";
        return (
          <div key={q} className="space-y-1">
            <label htmlFor={id} className="block text-sm font-medium">
              {label}
            </label>
            {q === "highest_normal_form" ? (
              <select id={id} className="input" value={value} onChange={(e) => onChange(q, e.target.value)} disabled={disabled}>
                <option value="">Choose...</option>
                {["1NF", "2NF", "3NF", "BCNF"].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            ) : q === "lossless" || q === "dependency_preserving" ? (
              <div id={id} role="radiogroup" aria-label={label} className="flex gap-2">
                {["yes", "no"].map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={value === v} className={`btn ${value === v ? "btn-primary" : ""}`} onClick={() => onChange(q, v)} disabled={disabled}>
                    {v}
                  </button>
                ))}
              </div>
            ) : q === "minimal_cover" || q === "bcnf_decomposition" || q === "3nf_synthesis" ? (
              <textarea id={id} className="input min-h-20 font-mono" value={value} onChange={(e) => onChange(q, e.target.value)} disabled={disabled} placeholder={HELP[q]} />
            ) : (
              <input id={id} className="input font-mono" value={value} onChange={(e) => onChange(q, e.target.value)} disabled={disabled} placeholder={HELP[q]} autoComplete="off" />
            )}
            {showModel && (
              <div className="muted font-mono text-xs">
                Model answer: {modelAnswer(problem, q)}
                {(q === "bcnf_decomposition" || q === "3nf_synthesis" || q === "minimal_cover") && " (other correct answers are accepted)"}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
