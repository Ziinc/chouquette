import { expect, test } from "@playwright/test";

test("counts down, pauses and resets", async ({ page }) => {
  await page.getByRole("button", { name: "5 min", exact: true }).click();
  await expect(page.getByText("05:00")).toBeVisible();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByText("04:58")).toBeVisible();
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByText("05:00")).toBeVisible();
  await expect(page.getByText("Ready")).toBeVisible();
});
