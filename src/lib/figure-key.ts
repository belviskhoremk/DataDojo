/**
 * Content-addressed name for a pre-rendered figure: a 53-bit hash (cyrb53) of the language and the exact
 * code. The build script (`scripts/render-figures.ts`) writes `public/figures/<key>.png`; the app looks up
 * the same key. Editing a figure's code changes its key, so a stale image can never be shown.
 */
export function figureKey(language: string, code: string): string {
  const s = `${language}\n${code}`;
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
}

