import { expect, test } from "@playwright/test";

test("makes a note and previews it", async ({ page }) => {
  await page.getByRole("button", { name: "New note" }).click();
  await page.getByRole("textbox", { name: "Title" }).fill("Plan");
  await page.getByRole("textbox", { name: "Body" }).fill("Ship **today**");
  await expect(page.getByRole("button", { name: "Open Plan" }).last()).toBeVisible();
  await expect(page.getByText("Ship today")).toBeVisible();
});
