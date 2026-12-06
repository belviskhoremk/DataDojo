import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { figureKey } from "../../src/lib/figure-key";
import { getContent } from "../../src/content";
import { listFigures } from "../../scripts/lib/figures";

describe("figureKey", () => {
  it("is stable, 14 hex characters, and depends on language and every character of the code", () => {
    const k = figureKey("python", "plt.plot([1, 2])");
    expect(k).toMatch(/^[0-9a-f]{14}$/);
    expect(figureKey("python", "plt.plot([1, 2])")).toBe(k);
    expect(figureKey("r", "plt.plot([1, 2])")).not.toBe(k);
    expect(figureKey("python", "plt.plot([1, 2]) ")).not.toBe(k);
  });

  it("gives distinct keys to all figures in the content", () => {
    const figs = listFigures(getContent());
    expect(figs.length).toBeGreaterThan(30);
    expect(new Set(figs.map((f) => f.key)).size).toBe(figs.length);
  });

  it("has a pre-rendered image for every figure", () => {
    const missing = listFigures(getContent()).filter((f) => !fs.existsSync(path.resolve("public/figures", `${f.key}.png`)));
    expect(missing.map((f) => f.where)).toEqual([]);
  });
});
