import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { resetData, sql } from "./support";

// Two resumes side by side, and taking parts of one into the other
// (.scratch/resume-compare): a single bullet, the ticked parts, or all.

const unit = (id: string, label: string, text: string) => ({ id, label, text });
const HERE = [unit("headline", "Headline", "Product designer"), unit("summary", "Summary", "I design calm tools."), unit("skills", "Skills", "Figma · Prototyping"), unit("interests", "Interests", "Chess")];
const THERE = [unit("headline", "Headline", "Product designer"), unit("summary", "Summary", "I design calm payment tools."), unit("skills", "Skills", "Figma · SQL · Research"), unit("languages", "Languages", "Dutch: Native")];

let [here, there] = ["", ""];
test.beforeEach(async () => {
  await resetData();
  const rows = await sql<{ id: string }>(`SELECT id FROM "Application" WHERE "awaitingReview" = false ORDER BY "createdAt", id LIMIT 2`);
  [here, there] = rows.map((row) => row.id);
  for (const [id, title, units] of [[here, "Designer at Ledgerly", HERE], [there, "Designer at Tidewater", THERE]] as const) {
    await sql(`UPDATE "Application" SET title = $2, "archivedAt" = NULL, language = 'English' WHERE id = $1`, [id, title]);
    await sql(`DELETE FROM "Document" WHERE "applicationId" = $1 AND kind = 'RESUME'`, [id]);
    await sql(`INSERT INTO "Document" (id, "applicationId", kind, units, "updatedAt") VALUES ($1, $2, 'RESUME', $3, now())`, [`compare-${id}`, id, JSON.stringify(units)]);
  }
});

const texts = async (id: string) => {
  const [row] = await sql<{ units: { id: string; text: string }[] }>(`SELECT units FROM "Document" WHERE "applicationId" = $1 AND kind = 'RESUME'`, [id]);
  return Object.fromEntries(row.units.map((entry) => [entry.id, entry.text]));
};
const expectAccessible = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.filter(({ impact }) => impact === "serious" || impact === "critical").map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
};

test("compares two resumes and takes one skill, then a part, then everything", async ({ page }) => {
  await page.goto(`/applications/${here}`);
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Compare resumes…" }).click();
  await page.getByLabel("Take parts from").selectOption({ label: "Designer at Tidewater" });
  await expect(page.getByText("1 part the same · 2 different · 1 only on this one · 1 only on the other")).toBeVisible();
  const parts = page.getByRole("list", { name: "Parts", exact: true });
  await expect(parts.getByRole("listitem", { name: "Headline" })).toHaveCount(0);
  await page.getByRole("radio", { name: "Everything" }).click();
  await expect(parts.getByRole("listitem", { name: "Headline" })).toContainText("The same");
  await expectAccessible(page);

  // One skill, and Undo.
  const skills = parts.getByRole("listitem", { name: "Skills", exact: true });
  await skills.getByRole("button", { name: "+ SQL" }).click();
  await expect(page.getByText("Took “SQL” from the other resume.")).toBeVisible();
  expect((await texts(here)).skills).toBe("Figma · Prototyping · SQL");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Undone. The resume is as it was.")).toBeVisible();
  expect((await texts(here)).skills).toBe("Figma · Prototyping");
  await expect(skills.getByRole("button", { name: "+ SQL" })).toBeVisible();

  // One part, on its own.
  await page.getByRole("button", { name: "Use the other one: Summary" }).click();
  await expect(page.getByText("Took “Summary” from the other resume.")).toBeVisible();
  await expect.poll(async () => (await texts(here)).summary).toBe("I design calm payment tools.");

  // All that's left. What only this resume has stays, and the other never changes.
  await page.getByRole("checkbox", { name: "Select all 2" }).check();
  await page.getByRole("button", { name: "Take 2 parts" }).click();
  await expect(page.getByText("Took 2 parts from the other resume.")).toBeVisible();
  expect(await texts(here)).toEqual({ headline: "Product designer", summary: "I design calm payment tools.", skills: "Figma · SQL · Research", languages: "Dutch: Native", interests: "Chess" });
  expect(await texts(there)).toEqual(Object.fromEntries(THERE.map(({ id, text }) => [id, text])));

  // Each merge is in the history.
  await page.getByRole("link", { name: "Back to the application" }).click();
  await page.getByRole("button", { name: "History" }).first().click();
  await expect(page.getByRole("list", { name: "Versions" }).getByRole("listitem").first()).toContainText("Took parts from the resume for “Designer at Tidewater”");
});

test("takes only the ticked parts, the other way round after Swap", async ({ page }) => {
  await page.goto(`/applications/${here}/compare?with=${there}`);
  await page.getByRole("link", { name: "Swap" }).click();
  await expect(page.getByLabel("Take parts from")).toHaveValue(here);
  await page.getByRole("checkbox", { name: "Interests" }).check();
  await page.getByRole("button", { name: "Take 1 part" }).click();
  await expect(page.getByText("Took 1 part from the other resume.")).toBeVisible();
  expect(await texts(there)).toMatchObject({ interests: "Chess", summary: "I design calm payment tools." });
  expect((await texts(here)).languages).toBeUndefined();
});

test("is accessible in the dark scheme and a narrow window, and warns about two languages", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "dossier_theme", value: "dark", url: baseURL! }]);
  await sql(`UPDATE "Application" SET language = 'German' WHERE id = $1`, [there]);
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto(`/applications/${here}/compare?with=${there}`);
  await expect(page.getByRole("note")).toContainText("This resume is in English and the other is in German.");
  await expectAccessible(page);
});
