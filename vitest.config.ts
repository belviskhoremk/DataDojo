import { defineConfig } from "vitest/config";
import path from "node:path";
import { readRawContent } from "./scripts/lib/content-files.ts";

export default defineConfig({
  plugins: [
    {
      name: "dojo-content-test",
      resolveId: (id) => (id === "virtual:dojo-content" ? "\0virtual:dojo-content" : null),
      load: (id) =>
        id === "\0virtual:dojo-content"
          ? `export default ${JSON.stringify(readRawContent(path.resolve(import.meta.dirname, "content")).content)};`
          : null,
    },
  ],
  test: {
    include: ["tests/unit/**/*.test.{ts,tsx}", "tests/integration/**/*.test.ts"],
    environment: "node",
    setupFiles: ["tests/unit/setup.ts"],
    testTimeout: 20000,
  },
});
