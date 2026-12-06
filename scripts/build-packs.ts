/** Builds public/packs/<id>.zip for every folder in templates/projects (excluding .solution). */
import fs from "node:fs";
import { buildPack, TEMPLATES } from "./lib/packs";

const ids = fs.existsSync(TEMPLATES) ? fs.readdirSync(TEMPLATES, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
for (const id of ids) {
  const r = await buildPack(id);
  console.log(`${id}: ${r.files} files, ${(r.bytes / 1024).toFixed(0)} KB`);
}
console.log(`Built ${ids.length} pack(s) into public/packs.`);
