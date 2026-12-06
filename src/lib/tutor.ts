/**
 * Optional AI tutor. Off by default; uses the learner's own API key, stored only
 * in this browser (IndexedDB). The SDK is loaded lazily so the app ships without it.
 */
export interface TutorRequest {
  apiKey: string;
  model: string;
  kind: "hint" | "feedback";
  prompt: string;
  language: string;
  code: string;
  checks?: { name: string; passed: boolean; message: string }[];
  modelAnswer?: string;
  keyPoints?: string[];
}

const SYSTEM = `You are a data science tutor inside DataDojo, a practice app for R and Python.
The learner studies data science at university level. Be precise and brief (at most 120 words).
For hints: point to the next step or the concept that is missing. Never write the full solution and never give complete working code; at most one short line of code.
For feedback on a written explanation: say what is correct, what is missing compared with the key points, and one thing to improve.
Do not use em dashes.`;

export async function askTutor(req: TutorRequest): Promise<string> {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic({ apiKey: req.apiKey, dangerouslyAllowBrowser: true });
  const failing = (req.checks ?? []).filter((c) => !c.passed).map((c) => `- ${c.name}: ${c.message}`).join("\n");
  const user =
    req.kind === "hint"
      ? `Exercise (${req.language}):\n${req.prompt}\n\nMy current code:\n\`\`\`\n${req.code}\n\`\`\`\n${failing ? `\nFailing checks:\n${failing}\n` : ""}\nGive me one hint.`
      : `Question:\n${req.prompt}\n\nKey points of a good answer:\n${(req.keyPoints ?? []).map((k) => `- ${k}`).join("\n")}\n\nModel answer:\n${req.modelAnswer ?? ""}\n\nMy answer:\n${req.code}\n\nGive me feedback.`;
  const response = await client.beta.messages.create({
    model: req.model || "claude-opus-5-5",
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system: SYSTEM,
    messages: [{ role: "user", content: user }],
  });
  if (response.stop_reason === "refusal") return "The tutor could not answer this request.";
  return response.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("\n")
    .trim();
}
