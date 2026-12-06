import { useState } from "react";
import type { ItemT } from "../content/parse";
import { askTutor } from "../lib/tutor";
import type { Settings } from "../store/db";
import type { CheckResult } from "../grading/grade";
import { Markdown } from "./Markdown";

export function TutorPanel({ item, code, checks, settings, written }: { item: ItemT; code: string; checks?: CheckResult[]; settings: Settings; written?: boolean }) {
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ask = async () => {
    setBusy(true);
    try {
      setAnswer(
        await askTutor({
          apiKey: settings.tutorApiKey,
          model: settings.tutorModel,
          kind: written ? "feedback" : "hint",
          prompt: item.type === "explain" ? item.question : item.prompt,
          language: item.language,
          code,
          checks,
          modelAnswer: item.type === "explain" ? item.model_answer : undefined,
          keyPoints: item.type === "explain" ? item.key_points : undefined,
        }),
      );
    } catch (e) {
      setAnswer(`The tutor is unavailable: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="panel space-y-2 p-3 text-sm">
      <button className="btn" onClick={ask} disabled={busy}>
        {busy ? "Asking..." : written ? "Ask the AI tutor for feedback" : "Ask the AI tutor for a hint"}
      </button>
      {answer && <Markdown text={answer} />}
      <p className="muted text-xs">Sends this exercise and your work to the Claude API with your key. Off by default; change it in Settings.</p>
    </div>
  );
}
