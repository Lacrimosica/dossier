import { expect, test } from "@playwright/test";

import { resetData, sql } from "./support";

// The resume footer: versions to switch between in Settings → Documents,
// each with its wording and, if chosen, the place and date and a signature
// drawn on the pad, printed at the end of the base resume.
test.beforeAll(async () => {
  await resetData();
});

test("signs the base resume's footer with the place, the date and a drawn signature, and switches versions", async ({ page }) => {
  await page.goto("/settings?section=documents");
  await page.getByLabel("Resume footer").selectOption("On every resume");
  await page.getByRole("button", { name: "Add version" }).click();
  await page.getByLabel("Footer name").fill("Waiver");
  await page.getByLabel("Footer name").press("Enter");
  await page.getByLabel("Wording").fill("I authorise the processing of my personal data.");
  await page.getByRole("switch", { name: "Place and date" }).click();
  await page.getByLabel("Place", { exact: true }).fill("Torino");
  await page.getByRole("switch", { name: "Signature" }).click();

  await page.getByRole("button", { name: "Draw signature" }).click();
  const dialog = page.getByRole("dialog", { name: "Draw your signature" });
  const pad = dialog.getByLabel("Signature pad");
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.6);
  await page.mouse.down();
  for (const [x, y] of [[0.35, 0.3], [0.5, 0.7], [0.65, 0.3], [0.8, 0.6]]) await page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 5 });
  await page.mouse.up();
  await dialog.getByRole("button", { name: "Use signature" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("img", { name: "Your signature" })).toHaveAttribute("src", /^data:image\/png;base64,/);
  await page.getByLabel("Place", { exact: true }).focus();
  await page.getByLabel("Place", { exact: true }).blur();
  await expect(page.getByText("Saved just now")).toBeVisible();

  const [stored] = await sql<{ value: string }>(`SELECT value FROM "ProfileField" WHERE key = 'signature'`);
  expect(stored.value).toMatch(/^data:image\/png;base64,/);

  await page.goto("/resume");
  const resume = page.getByRole("article", { name: "Resume" });
  await expect(resume.getByText("I authorise the processing of my personal data.")).toBeVisible();
  await expect(resume.getByText(/^Torino, \d{1,2} \w+ \d{4}$/)).toBeVisible();
  await expect(resume.getByRole("img", { name: "Signature" })).toBeVisible();
  await expect(resume.getByText("Jane Doe", { exact: true }).last()).toBeVisible();

  // A tailored resume can be signed on another day, which stays after a reload.
  const [application] = await sql<{ id: string }>(`SELECT "applicationId" AS id FROM "Document" WHERE kind = 'RESUME' LIMIT 1`);
  await page.goto(`/applications/${application.id}`);
  await page.getByLabel("Signature date").fill("2026-11-13");
  await page.getByLabel("Signature date").press("Enter");
  await expect(resume.getByText("Torino, 13 November 2026")).toBeVisible();
  await page.reload();
  await expect(resume.getByText("Torino, 13 November 2026")).toBeVisible();
  await page.getByRole("button", { name: "Reset signature date" }).click();
  await expect(resume.getByText("Torino, 13 November 2026")).toHaveCount(0);

  // Back to the first version: the consent line on its own.
  await page.goto("/settings?section=documents");
  await page.getByRole("radio", { name: "Privacy consent" }).check();
  await expect(page.getByText("Saved just now")).toBeVisible();
  await page.goto("/resume");
  await expect(resume.getByText(/Autorizzo il trattamento/)).toBeVisible();
  await expect(resume.getByRole("img", { name: "Signature" })).toHaveCount(0);

  // Any version can be renamed or deleted without switching to it, and a delete undone.
  await page.goto("/settings?section=documents");
  await page.getByRole("button", { name: "Rename “Waiver”" }).click();
  await page.getByLabel("Footer name").fill("Full waiver");
  await page.getByLabel("Footer name").press("Enter");
  await page.getByRole("button", { name: "Delete “Full waiver”" }).click();
  await expect(page.getByRole("radio", { name: "Full waiver" })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Saved just now")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("radio", { name: "Full waiver" })).not.toBeChecked();
  await expect(page.getByRole("radio", { name: "Privacy consent" })).toBeChecked();
});
