import { expect, test } from "@playwright/test";

test("a server function answers, and Link navigates between routes", async ({ page }) => {
  await expect(page.getByText("Home", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Greet" }).click();
  await expect(page.getByText(/^Hello from Node \d+$/)).toBeVisible();
  await page.getByRole("link", { name: "About" }).click();
  await expect(page.getByText("About us")).toBeVisible();
  await page.getByRole("link", { name: "Home" }).click();
  await expect(page.getByText("Home", { exact: true })).toBeVisible();
});
