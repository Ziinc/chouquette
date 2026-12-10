import { expect, test } from "@playwright/test";

test("next/link navigates between pages, and back", async ({ page }) => {
  await expect(page.getByText("Home", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "About" }).click();
  await expect(page.getByText("About us")).toBeVisible();
  await page.getByRole("link", { name: "Back home" }).click();
  await expect(page.getByText("Home", { exact: true })).toBeVisible();
});
