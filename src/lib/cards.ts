import { useLiveQuery } from "dexie-react-hooks";
import { getContent } from "../content";
import type { CardT } from "../content/parse";
import { db, type MyCard } from "../store/db";

/** An own card in the shape of a content card, so review and scheduling treat both alike. */
export function toCardT(m: MyCard): CardT & { mine: true; source?: MyCard["source"] } {
  return {
    id: m.id,
    front: m.front,
    back: m.back,
    code_r: m.code_r || undefined,
    code_python: m.code_python || undefined,
    code_sql: m.code_sql || undefined,
    skills: m.skills.length ? m.skills : ["f1.help"],
    tracks: (m.tracks.length ? m.tracks : ["A"]) as CardT["tracks"],
    beyond_course: false,
    interview: false,
    module: m.module,
    file: "",
    mine: true,
    source: m.source,
  };
}

export const isMine = (id: string) => id.startsWith("my-");

export function newCardId(prefix = "my"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Content cards and own cards, own cards first. */
export async function getAllCards(): Promise<(CardT & { mine?: boolean })[]> {
  const mine = (await db.myCards.orderBy("createdAt").toArray()).map(toCardT);
  return [...mine, ...getContent().cards];
}

/** A lookup over content and own cards, live. Undefined while loading. */
export function useCardLookup(): ((id: string) => (CardT & { mine?: boolean }) | undefined) | undefined {
  const mine = useLiveQuery(() => db.myCards.toArray(), []);
  if (!mine) return undefined;
  const byId = new Map(mine.map((m) => [m.id, toCardT(m)]));
  const c = getContent();
  return (id: string) => byId.get(id) ?? c.byId.card.get(id);
}

/** Saves an own card; keeps the creation date of an existing one. */
export async function saveMyCard(card: Omit<MyCard, "createdAt"> & { createdAt?: number }): Promise<void> {
  const prev = await db.myCards.get(card.id);
  await db.myCards.put({ ...card, createdAt: prev?.createdAt ?? card.createdAt ?? Date.now(), updatedAt: prev ? Date.now() : undefined });
}

/** Deletes an own card and its review schedule. */
export async function deleteMyCard(id: string): Promise<void> {
  await db.transaction("rw", db.myCards, db.reviews, async () => {
    await db.myCards.delete(id);
    await db.reviews.delete(id);
  });
}
