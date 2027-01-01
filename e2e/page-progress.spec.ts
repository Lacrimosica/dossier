import { expect, test } from "@playwright/test";

import { resetData } from "./support";

// The bar along the top of the window while the next page loads.
test.beforeAll(resetData);

test("shows while a page loads, and goes once it's there", async ({ page }) => {
  await page.goto("/");
  const bar = page.getByRole("progressbar", { name: "Loading the page" });
  await expect(bar).toHaveCount(0);

  // Hold the next page's data back, as a slow server would.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/inbox\?_rsc=/, async (route) => {
    await held;
    await route.continue();
  });
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /^Inbox/ }).click();
  await expect(bar).toBeVisible();
  // It doesn't cover the page: the sidebar still takes clicks.
  await expect(bar).toHaveCSS("height", "3px");
  await expect(bar).toHaveCSS("pointer-events", "none");

  release();
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
  await expect(bar).toHaveCount(0);

  // Back is a change of page too, and mustn't leave a bar behind.
  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(bar).toHaveCount(0);
});
