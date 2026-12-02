import { expect, test } from "@playwright/test";

test("chooses a plan and dismisses the confirmation", async ({ page }) => {
  await expect(page.getByRole("progressbar", { name: "Setup" })).toBeVisible();
  await page.getByRole("button", { name: "Choose Pro" }).click();
  await expect(page.getByText("You're on Pro.")).toBeVisible();
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByText("You're on Pro.")).toBeHidden();
});
