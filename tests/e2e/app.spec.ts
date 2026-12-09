import fs from "node:fs";
import { expect, test } from "@playwright/test";
import { countAttempts, readDbItem, readItem, readLab, seedPlan, setEditor } from "./helpers";

test.describe.configure({ mode: "serial" });

test("complete a Today session with one R and one Python item, then reload", async ({ page }) => {
  const r = readItem("r/F2/r-pipe-001.yaml");
  const py = readItem("python/F3/py-sets-001.yaml");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
  await seedPlan(page, [`item:${r.id}`, `item:${py.id}`]);
  await page.reload();
  await page.getByTestId("start-session").click();

  await expect(page.getByText("Step 1 of 2")).toBeVisible();
  await setEditor(page, r.solution);
  await page.getByTestId("submit").click();
  await expect(page.getByText(/Solved/)).toBeVisible({ timeout: 240_000 });
  await page.getByTestId("next-step").click();

  await expect(page.getByText("Step 2 of 2")).toBeVisible();
  await setEditor(page, py.solution);
  await page.getByTestId("submit").click();
  await expect(page.getByText(/Solved/)).toBeVisible({ timeout: 240_000 });
  await page.getByTestId("next-step").click();
  await expect(page.getByRole("heading", { name: "Session complete" })).toBeVisible();

  expect(await countAttempts(page)).toBeGreaterThanOrEqual(2);
  // Persistence: reload and confirm the attempts and the plan progress survive.
  await page.reload();
  expect(await countAttempts(page)).toBeGreaterThanOrEqual(2);
  await page.goto("/");
  await expect(page.getByTestId("start-session")).toHaveText(/Continue session/);
});

test("complete one lab step", async ({ page }) => {
  const lab = readLab("lab-online-retail-rfm");
  const step = lab.steps[0];
  await page.goto(`/labs/${lab.id}`);
  await setEditor(page, step.solution, 0);
  await page.getByTestId(`check-${step.id}`).click();
  await expect(page.locator("#step-0").getByText("✓")).toBeVisible({ timeout: 240_000 });
});

test("download a project pack", async ({ page }) => {
  await page.goto("/projects/proj-bike-demand-forecast");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-pack").click()]);
  expect(download.suggestedFilename()).toBe("proj-bike-demand-forecast.zip");
  const file = await download.path();
  const bytes = fs.readFileSync(file);
  expect(bytes.subarray(0, 2).toString()).toBe("PK");
});

test("import and export progress as JSON", async ({ page }) => {
  await page.goto("/settings");
  const attempts = [
    { itemId: "r-pipe-001", kind: "item", timestamp: Date.now() - 86_400_000, passed: true, hintsUsed: 0, solutionViewed: false, language: "r", skills: ["r.pipe"], module: "F2" },
    { itemId: "py-sets-001", kind: "item", timestamp: Date.now(), passed: false, hintsUsed: 1, solutionViewed: false, language: "python", skills: ["py.sets"], module: "F3" },
  ];
  const backup = { app: "datadojo", version: 1, exportedAt: new Date().toISOString(), tables: { attempts, reviews: [] } };
  page.on("dialog", (d) => d.accept());
  await page.getByTestId("import").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(page.getByText("Imported 2 attempts")).toBeVisible();

  // Persistence after reload, then export returns the same attempts.
  await page.reload();
  expect(await countAttempts(page)).toBe(2);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export").click()]);
  const json = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
  expect(json.app).toBe("datadojo");
  expect(json.tables.attempts.map((a: { itemId: string }) => a.itemId).sort()).toEqual(["py-sets-001", "r-pipe-001"]);

  // A file that is not a backup is rejected and leaves the data untouched.
  await page.getByTestId("import").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from('{"hello":1}') });
  await expect(page.getByText("not a DataDojo backup")).toBeVisible();
  expect(await countAttempts(page)).toBe(2);
});

test("solve a SQL sandbox item and an algebra item", async ({ page }) => {
  await page.goto("/exercise/db-sql-null-001");
  await expect(page.getByText(/Schema \(\d+ tables\)/)).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("submit").click();
  await expect(page.getByText(/expected 2/)).toBeVisible({ timeout: 30_000 });
  await setEditor(page, "SELECT product_id, name\nFROM product\nWHERE supplier_id IS NULL;");
  await page.getByTestId("submit").click();
  await expect(page.getByRole("status").filter({ hasText: "Solved" })).toBeVisible({ timeout: 30_000 });

  await page.goto("/exercise/db-relalg-select-001");
  await setEditor(page, "π[name](σ[programme = 'MADS'](Student))");
  await page.getByTestId("submit").click();
  await expect(page.getByRole("status").filter({ hasText: "Solved on the first try" })).toBeVisible();
  expect(await countAttempts(page)).toBeGreaterThanOrEqual(2);
});

test("solve a MongoDB item and a Pregel item", async ({ page }) => {
  await page.goto("/exercise/db-mongo-find-001");
  await page.getByTestId("submit").click();
  await expect(page.getByText(/expected/).first()).toBeVisible({ timeout: 30_000 });
  await setEditor(page, 'db.trips.find({ city: "Kara", status: "completed" })');
  await page.getByTestId("submit").click();
  await expect(page.getByRole("status").filter({ hasText: "Solved" })).toBeVisible({ timeout: 30_000 });

  const pregel = readDbItem("DB10/db-pregel-max-001.yaml");
  await page.goto(`/exercise/${pregel.id}`);
  await setEditor(page, pregel.solution);
  await page.getByTestId("submit").click();
  await expect(page.getByRole("status").filter({ hasText: "Solved" })).toBeVisible({ timeout: 120_000 });
});

test("an exam shapes the weekly review and the daily plan", async ({ page }) => {
  const d = new Date(Date.now() + 5 * 86_400_000);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  await page.goto("/goals");
  await page.getByLabel("Date", { exact: true }).fill(date);
  await page.getByLabel("Title", { exact: true }).fill("Databases exam");
  await page.getByLabel("Modules the exam covers").selectOption("DB1");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Databases exam", { exact: true })).toBeVisible();

  // The review reads the week once per visit: reload so it sees the exam.
  await page.reload();
  const db1 = page.getByRole("checkbox", { name: /DB1 .*Databases exam in 5 days/ });
  await expect(db1).toBeChecked();
  await page.getByRole("button", { name: "Save review" }).click();
  await expect(page.getByRole("status").filter({ hasText: "focus on DB1" })).toBeVisible();

  await page.goto("/");
  await expect(page.getByLabel("Upcoming exams")).toContainText("Databases exam in 5 days");
  await page.getByRole("button", { name: "Regenerate" }).click();
  await expect(page.getByText("Exam in 5 days (DB1)").first()).toBeVisible();
});

test("log time, finish a project and see it in the Portfolio and its export", async ({ page }) => {
  await page.goto("/projects/proj-lome-lux-climate");
  await expect(page.getByTestId("requirements")).toContainText("Quarto");
  await page.getByLabel("Hours", { exact: true }).fill("2.5");
  await page.getByLabel("What you did").fill("Fetched both stations");
  await page.getByRole("button", { name: "Log time" }).click();
  await expect(page.getByText("2.5 h in total")).toBeVisible();

  // Quick successive ticks must all be kept.
  for (const cb of await page.getByRole("checkbox", { name: /Milestone done/ }).all()) await cb.click();
  for (const cb of await page.getByRole("checkbox", { name: /Milestone done/ }).all()) await expect(cb).toBeChecked();

  await page.getByLabel("Repository").fill("github.com/me/climate");
  await expect(page.getByText("Use a full address starting with https://")).toBeVisible();
  await expect(page.getByTestId("finish-project")).toBeDisabled();
  await page.getByLabel("Repository").fill("https://github.com/me/climate");
  await page.getByTestId("finish-project").click();
  await expect(page.getByRole("button", { name: "In the portfolio" })).toBeVisible();

  await page.goto("/portfolio");
  await expect(page.getByTestId("portfolio-proj-lome-lux-climate")).toContainText("Repository");
  await expect(page.getByTestId("portfolio-md")).toContainText("[Repository](https://github.com/me/climate)");
  await expect(page.getByTestId("portfolio-md")).toContainText("2.5 hours");
});

test("make a card after an exercise and find it in your deck", async ({ page }) => {
  await page.goto("/exercise/py-f1-help-choose-001");
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await page.getByTestId("make-card").click();
  const form = page.getByRole("form", { name: "Make a card" });
  await form.getByLabel("Front (question)").fill("What goes into a minimal reproducible example?");
  await form.getByLabel("Back (answer)").fill("Tiny data, the code that fails, the full error, expected result, versions.");
  await form.getByRole("button", { name: "Save card" }).click();
  await expect(page.getByText(/Saved to your deck/)).toBeVisible();
  await page.goto("/cards");
  await page.getByRole("tab", { name: /Your cards \(1\)/ }).click();
  await expect(page.getByText("What goes into a minimal reproducible example?")).toBeVisible();
});

test("set a starting point on first launch and see the day's modules", async ({ page }) => {
  await page.goto("/");
  const prompt = page.getByTestId("starting-point-prompt");
  await expect(prompt).toBeVisible();
  await prompt.getByRole("button", { name: "Choose what I already know" }).click();
  for (const m of ["F1", "F2", "F3", "F4"]) await prompt.getByRole("checkbox", { name: new RegExp(`^${m} `) }).check();
  await prompt.getByTestId("save-starting-point").click();
  await expect(page.getByTestId("starting-point-prompt")).toBeHidden();
  const line = page.getByTestId("day-modules");
  await expect(line).toBeVisible();
  await expect(line).not.toContainText(/F[1-4] /);
});

test("collapse the navigation and start over from Settings", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/settings");
  const nav = page.getByRole("complementary", { name: "Main navigation" });
  await expect(nav).toBeVisible();
  await page.getByTestId("nav-hide").click();
  await expect(nav).toBeHidden();
  await page.reload();
  await expect(nav).toBeHidden(); // the choice is remembered
  await page.getByTestId("nav-show").click();
  await expect(nav).toBeVisible();

  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("datadojo");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction("attempts", "readwrite");
          tx.objectStore("attempts").add({ itemId: "py-sets-001", kind: "item", timestamp: Date.now(), passed: true, hintsUsed: 0 });
          tx.oncomplete = () => {
            req.result.close();
            resolve();
          };
        };
      }),
  );
  expect(await countAttempts(page)).toBe(1);
  page.once("dialog", (d) => d.accept());
  await page.getByTestId("reset-progress").click();
  await expect(page.getByTestId("starting-point-prompt")).toBeVisible();
  expect(await countAttempts(page)).toBe(0);
});
