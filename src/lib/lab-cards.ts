import type { MyCard } from "../store/db";

interface LabLike {
  id: string;
  title: string;
  modules: string[];
  skills: string[];
  tracks: string[];
  steps: ({ id: string; question?: string; choices?: { text: string; correct: boolean; why?: string }[] } & Record<string, unknown>)[];
  model_conclusion: string;
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * Cards made from a finished lab: one per judgement question (the right answer and why) and one with the
 * learner's own conclusion next to the model one. Ids are stable, so finishing again adds nothing twice.
 */
export function labCards(lab: LabLike, conclusion: string, now: number): MyCard[] {
  const base = {
    module: lab.modules[0],
    skills: lab.skills,
    tracks: lab.tracks,
    source: { kind: "lab" as const, id: lab.id, title: lab.title },
    createdAt: now,
  };
  const cards: MyCard[] = [];
  for (const st of lab.steps) {
    if (!st.question || !st.choices) continue;
    const right = st.choices.filter((c) => c.correct);
    if (!right.length) continue;
    cards.push({
      ...base,
      id: `my-lab-${lab.id}-${st.id}`,
      front: `Lab "${lab.title}": ${squash(st.question)}`,
      back: right.map((c) => `${squash(c.text)}${c.why ? `\n\n${squash(c.why)}` : ""}`).join("\n\n"),
    });
  }
  if (conclusion.trim())
    cards.push({
      ...base,
      id: `my-lab-${lab.id}-conclusion`,
      front: `Lab "${lab.title}": what did you find, and what should the stakeholder do?`,
      back: `Your conclusion: ${squash(conclusion)}\n\nModel conclusion: ${squash(lab.model_conclusion)}`,
    });
  return cards;
}
