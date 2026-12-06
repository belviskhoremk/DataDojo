import raw from "virtual:dojo-content";
import { parseContent, type Content } from "./parse";

let cached: Content | null = null;

/** The validated content catalogue, parsed once. Invalid files are skipped and logged. */
export function getContent(): Content {
  if (!cached) {
    const { content, errors } = parseContent(raw);
    if (errors.length) console.warn("[content] invalid files skipped", errors);
    cached = content;
  }
  return cached;
}

export type { Content } from "./parse";
