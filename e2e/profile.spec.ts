import { expect, test } from "@playwright/test";

import { resetData } from "./support";

// The profile end to end (E4): basics, skills and languages, a new role with
// a skill attached, all kept after a reload and shown on the base resume.
test.beforeAll(resetData);

test("fills in the profile, keeps it and shows it on the base resume", async ({ page }) => {
  await page.goto("/profile");
  await page.getByLabel("Full name").fill("John Doe");
  await page.getByLabel("City").fill("Utrecht");
  await page.getByLabel("City").blur();
  await expect(page.getByText("Saved just now")).toBeVisible();

  await page.getByRole("navigation", { name: "Profile sections" }).getByRole("link", { name: /Skills & languages/ }).click();
  await page.getByLabel("Add a skill").fill("Accessibility");
  await page.getByLabel("Add a skill").press("Enter");
  await expect(page.getByRole("list", { name: "Your skills" })).toContainText("Accessibility");
  // Found in any language, picked from the list, then added (.scratch/language-codes).
  const language = page.getByRole("combobox", { name: "Language" });
  await language.fill("Franç");
  await expect(page.getByRole("listbox", { name: "Languages" }).getByRole("option").first()).toContainText("French");
  await language.press("Enter");
  await expect(language).toHaveValue("French");
  await language.press("Enter");
  await expect(page.getByLabel("French level")).toBeVisible();
  // The same language under another name updates it instead of adding it twice.
  await language.fill("Francese");
  await language.press("Enter");
  await language.press("Enter");
  // The toast comes only from the update; the count alone would pass before a second row could arrive.
  await expect(page.getByText(/^Updated French to /)).toBeVisible();
  await expect(page.getByRole("list", { name: "Your languages" }).getByText("French", { exact: true })).toHaveCount(1);

  await page.getByRole("navigation", { name: "Profile sections" }).getByRole("link", { name: /Experience/ }).click();
  await page.getByRole("button", { name: "+ Add a role" }).click();
  await expect(page.getByLabel("Role", { exact: true })).toBeFocused();
  await page.getByLabel("Role", { exact: true }).fill("Design Lead");
  await page.getByLabel("Company", { exact: true }).fill("Acme Payments");
  await page.getByLabel("About the company or role").fill("Payouts for online marketplaces, 60 people");
  await page.getByLabel("What you did").fill("Led the redesign of the payout flow\nSet up the design system");
  await page.getByLabel("Find or add a skill for this role").fill("Accessibility");
  await page.getByLabel("Find or add a skill for this role").press("Enter");
  await page.getByLabel("What you did").blur();
  await expect(page.getByText("Saved just now")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: /Design Lead.*Acme Payments/ })).toBeVisible();
  await page.getByRole("navigation", { name: "Profile sections" }).getByRole("link", { name: /Skills & languages/ }).click();
  await expect(page.getByRole("list", { name: "Your languages" }).getByText("French", { exact: true })).toHaveCount(1);
  await page.getByRole("navigation", { name: "Profile sections" }).getByRole("link", { name: /Basics/ }).click();
  await expect(page.getByLabel("Full name")).toHaveValue("John Doe");

  await page.goto("/resume");
  const resume = page.getByRole("article", { name: "Resume" });
  await expect(resume).toContainText("John Doe");
  await expect(resume).toContainText("Acme Payments");
  // The line about the company, in italics under the role's title (#257).
  await expect(resume.getByText("Payouts for online marketplaces, 60 people")).toHaveCSS("font-style", "italic");
  await expect(resume).toContainText("Led the redesign of the payout flow");
});

test("puts skills in groups and prints a line per group on the base resume (#280)", async ({ page }) => {
  await page.goto("/profile?section=skills");
  await page.getByRole("button", { name: "Add a group" }).click();
  await page.getByLabel("Group name").fill("Tools");
  await page.getByLabel("Group name").blur();
  await page.getByRole("group", { name: "Skills not in a group" }).getByRole("button", { name: "Figma" }).click();
  await page.getByLabel("Move selected skills to").selectOption({ label: "Tools" });
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByLabel("Add the skill to").selectOption({ label: "Tools" });
  await page.getByLabel("Add a skill").fill("Ahrefs");
  await page.getByLabel("Add a skill").press("Enter");
  await expect(page.getByRole("list", { name: "Skills in Tools" })).toContainText("Ahrefs");
  await expect(page.getByText("Saved just now")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("list", { name: "Skills in Tools" })).toContainText("Figma");
  await page.goto("/resume");
  const skills = page.getByRole("article", { name: "Resume" }).locator('[data-unit="skills"] p');
  await expect(skills.first()).toHaveText("Tools: Figma · Ahrefs");
  await expect(skills.first().locator("strong")).toHaveText("Tools:");
});

test("adds a project with its skills and shows it on the base resume (PRO-13)", async ({ page }) => {
  await page.goto("/profile?section=projects");
  await page.getByRole("button", { name: "+ Add a project" }).click();
  await expect(page.getByLabel("Project", { exact: true })).toBeFocused();
  await page.getByLabel("Project", { exact: true }).fill("Churn predictor");
  await page.getByLabel("Link", { exact: true }).fill("https://github.com/jane/churn");
  await page.getByLabel("What you did").fill("Trained a model on two years of usage data\nShipped a dashboard the support team uses daily");
  await page.getByLabel("Find or add a skill for this project").fill("Figma");
  await page.getByLabel("Find or add a skill for this project").press("Enter");
  await page.getByLabel("What you did").blur();
  await expect(page.getByText("Saved just now")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: /Churn predictor.*github\.com\/jane\/churn/ })).toBeVisible();

  await page.goto("/resume");
  const resume = page.getByRole("article", { name: "Resume" });
  await expect(resume.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect(resume).toContainText("Churn predictor, github.com/jane/churn");
  await expect(resume).toContainText("Shipped a dashboard the support team uses daily");
});
