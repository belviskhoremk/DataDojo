/**
 * Pre-renders every figure the app draws from code (gallery, recreate targets, critique and question
 * figures) to public/figures/<key>.png, so they show instantly and offline without booting a runtime.
 * The key hashes the language and the exact code (src/lib/figure-key.ts), so only new or changed figures
 * are rendered, and PNGs no figure uses any more are deleted.
 *
 * Python: matplotlib through the normal engine (Agg to PNG). R: webR in Node has no canvas, so the last
 * ggplot the code produced is printed to a ragg PNG device of the same size as the browser's canvas.
 *
 *   npm run figures:build            render what is missing
 *   npm run figures:build -- --force render everything again
 */
import fs from "node:fs";
import path from "node:path";
import { parseContent } from "../src/content/parse";
import { freshEnvId, prepare } from "../src/grading/grade";
import type { EngineAPI } from "../src/runtimes/protocol";
import { readRawContent } from "./lib/content-files";
import { listFigures } from "./lib/figures";
import { createNodePython, createNodeR } from "./lib/node-engines";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "public/figures");
const FORCE = process.argv.includes("--force");

const { content: raw } = readRawContent(path.join(ROOT, "content"));
const { content: c, errors } = parseContent(raw);
if (errors.length) {
  console.error(`Content has ${errors.length} schema error(s); run validate:content first.`);
  process.exit(1);
}

fs.mkdirSync(OUT, { recursive: true });
const figures = listFigures(c);
const wanted = new Set(figures.map((f) => `${f.key}.png`));
for (const f of fs.readdirSync(OUT)) {
  if (f.endsWith(".png") && !wanted.has(f)) {
    fs.rmSync(path.join(OUT, f));
    console.log(`removed unused ${f}`);
  }
}
const todo = figures.filter((f) => FORCE || !fs.existsSync(path.join(OUT, `${f.key}.png`)));
console.log(`${figures.length} figures, ${todo.length} to render.`);
if (!todo.length) process.exit(0);

let py: EngineAPI | undefined;
let r: Awaited<ReturnType<typeof createNodeR>> | undefined;
const failures: string[] = [];

for (const f of todo) {
  const file = path.join(OUT, `${f.key}.png`);
  try {
    if (f.language === "python") {
      py ??= await createNodePython();
      await prepare(py, f);
      const env = freshEnvId("fig");
      await py.newEnv(env);
      const res = await py.exec(env, f.code, { images: true });
      await py.dropEnv(env);
      if (res.error) throw new Error(res.error.message);
      const img = res.images[res.images.length - 1];
      if (!img) throw new Error("no figure produced");
      fs.writeFileSync(file, Buffer.from(img.replace(/^data:image\/png;base64,/, ""), "base64"));
    } else {
      if (!r) {
        r = await createNodeR();
        await r.engine.preload(["ragg"]);
      }
      await prepare(r.engine, f);
      const env = freshEnvId("fig");
      await r.engine.newEnv(env);
      const res = await r.engine.exec(env, f.code, { images: false });
      if (res.error) {
        await r.engine.dropEnv(env);
        throw new Error(res.error.message);
      }
      // The last ggplot the code showed, else the last ggplot object left in the environment.
      const ok = await r.webR.evalRBoolean(`local({
        plots <- get(${JSON.stringify(env)}, envir = .dojo$plots)
        p <- if (length(plots)) attr(plots[[length(plots)]], "obj") else NULL
        if (is.null(p)) {
          e <- get(${JSON.stringify(env)}, envir = .dojo$envs)
          gg <- Filter(function(v) inherits(v, "ggplot"), mget(ls(e), envir = e))
          if (length(gg)) p <- gg[[length(gg)]]
        }
        if (is.null(p)) return(FALSE)
        ragg::agg_png("/tmp/dojo-figure.png", width = 672, height = 432, res = 96, background = "white")
        on.exit(grDevices::dev.off())
        print(p)
        TRUE
      })`);
      await r.engine.dropEnv(env);
      if (!ok) throw new Error("no ggplot produced");
      fs.writeFileSync(file, await r.webR.FS.readFile("/tmp/dojo-figure.png"));
    }
    console.log(`rendered ${f.where} -> ${f.key}.png`);
  } catch (e) {
    failures.push(`${f.where}: ${(e as Error).message}`);
  }
}

if (failures.length) {
  console.error(`\n${failures.length} figure(s) failed:\n${failures.map((m) => `  - ${m}`).join("\n")}`);
  process.exit(1);
}
process.exit(0);
