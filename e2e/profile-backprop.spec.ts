import { expect, test } from "@playwright/test";

import { resetData, sql } from "./support";

// Back to the profile (.scratch/profile-backprop): what's added while
// tailoring an application goes to the profile through the same checks and
// Undo as the profile chat. A skill typed on the resume, a role's point, a
// fact told for one application, and a request the Refine chat turned down.
let applicationId = "";
let url = "";
test.beforeEach(async () => {
  await resetData();
  const [ledgerly] = await sql<{ id: string }>(`SELECT id FROM "Application" WHERE company = 'Ledgerly' LIMIT 1`);
  applicationId = ledgerly.id;
  url = `/applications/${ledgerly.id}`;
});

/** Changes one unit of Ledgerly's tailored resume, as editing it by hand would. */
async function editUnit(unitId: string, change: (text: string) => string) {
  const [resume] = await sql<{ units: { id: string; text: string }[] }>(`SELECT units FROM "Document" WHERE "applicationId" = $1 AND kind = 'RESUME'`, [applicationId]);
  const units = resume.units.map((unit) => (unit.id === unitId ? { ...unit, text: change(unit.text) } : unit));
  await sql(`UPDATE "Document" SET units = $2 WHERE "applicationId" = $1 AND kind = 'RESUME'`, [applicationId, JSON.stringify(units)]);
}

const kubernetesSkills = () => sql(`SELECT id FROM "Skill" WHERE name = 'Kubernetes'`);

test("adds a skill typed on the resume to the profile, and Undo takes it back", async ({ page }) => {
  await editUnit("skills", (text) => `${text} · Kubernetes`);
  await page.goto(url);
  const note = page.getByRole("note");
  await note.getByRole("button", { name: "On this resume, not in your profile · 1" }).click();
  await note.getByRole("button", { name: "Add Kubernetes in your profile" }).click();
  await expect(page.getByText("Added Kubernetes to your profile.")).toBeVisible();
  await expect.poll(async () => (await kubernetesSkills()).length).toBe(1);
  // The profile has it now, so the note has nothing left to offer.
  await expect(note.getByRole("button", { name: /^On this resume, not in your profile/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Undone.")).toBeVisible();
  await expect.poll(async () => (await kubernetesSkills()).length).toBe(0);

  await page.reload();
  await note.getByRole("button", { name: "On this resume, not in your profile · 1" }).click();
  await note.getByRole("button", { name: "Add Kubernetes in your profile" }).click();
  await expect(page.getByText("Added Kubernetes to your profile.")).toBeVisible();
  await page.goto("/profile?section=skills");
  await expect(page.getByRole("list", { name: "Your skills" })).toContainText("Kubernetes");
});

test("saves a point from a role on the resume to that role in the profile", async ({ page }) => {
  const [role] = await sql<{ id: string }>(`SELECT id FROM "Experience" WHERE company = 'Northwind Logistics'`);
  const point = "Ran the accessibility audit of the dispatcher app";
  await editUnit(`experience:${role.id}`, (text) => `${text}\n${point}`);
  await page.goto(url);
  const unit = page.locator(`[data-unit="experience:${role.id}"]`);
  await unit.hover();
  await unit.getByRole("button", { name: /^Save points from the .+ to your profile$/ }).click();

  const dialog = page.getByRole("dialog", { name: "Save points to your profile" });
  await expect(dialog.getByRole("textbox", { name: "Point 4" })).toHaveValue(point);
  // Points that read like the role's own start unticked; the new one doesn't.
  await expect(dialog.getByRole("checkbox", { name: "Save point 2" })).not.toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: "Save point 4" })).toBeChecked();
  for (const number of [1, 2, 3]) await dialog.getByRole("checkbox", { name: `Save point ${number}` }).setChecked(false);
  await dialog.getByRole("button", { name: "Save to profile" }).click();

  await expect(page.getByText("Saved the point to your profile.")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  const [saved] = await sql<{ bullets: string }>(`SELECT bullets FROM "Experience" WHERE id = $1`, [role.id]);
  expect(saved.bullets.split("\n")).toEqual([
    "Led the redesign of the carrier portal used daily by 4,000+ dispatchers",
    "Built and maintained the design system across six product teams",
    "Mentored three junior designers through their first year",
    point,
  ]);
});

test("moves a fact told for one application to the profile's facts", async ({ page }) => {
  await page.goto(`${url}?tab=posting`);
  const card = page.getByRole("region", { name: "Facts for this application" });
  await expect(card.getByRole("textbox", { name: "Fact 1", exact: true })).toHaveValue(/freelance invoicing/);
  await card.getByRole("button", { name: "Move fact 1 to your profile" }).click();
  await expect(page.getByText("Moved to your profile's facts, for every application.")).toBeVisible();
  await expect(card.getByRole("textbox", { name: "Fact 1", exact: true })).toHaveCount(0);

  await page.goto("/profile?section=facts");
  await expect(page.getByRole("list", { name: "Facts" }).getByRole("textbox", { name: "Fact 3", exact: true })).toHaveValue(/freelance invoicing/);
});

test("opens the profile chat with a request the Refine chat turned down", async ({ page }) => {
  await page.goto(url);
  await page.getByRole("textbox", { name: "Ask for a change" }).fill("Say I have ten years of Kubernetes experience");
  await page.getByRole("textbox", { name: "Ask for a change" }).press("Enter");
  const log = page.getByRole("log", { name: "Conversation" });
  await expect(log.getByText(/doesn't mention Kubernetes/)).toBeVisible();

  const link = log.getByRole("link", { name: "Add it to my profile" });
  // Only ids in the address: the request itself is read on the server.
  await expect(link).toHaveAttribute("href", new RegExp(`^/profile\\?chat=${applicationId}&from=[^&]+$`));
  await link.click();

  const panel = page.getByRole("dialog", { name: "Add with AI" });
  const box = panel.getByRole("textbox", { name: "Tell me what to add" });
  await expect(box).toHaveValue(/On my application to Ledgerly, I asked: “Say I have ten years of Kubernetes experience”/);
  await expect(box).toBeFocused();
});
