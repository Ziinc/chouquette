import { render, screen, user, within } from "chouquette/test";
import { expect, test } from "vitest";
import { Plans } from "./plans";

test("three plans, each a card with its price and a button", () => {
  render(<Plans />);
  expect(screen.getByRole("heading", { name: "Pick a plan" })).toBeVisible();
  for (const name of ["Free", "Pro", "Team"]) expect(screen.getByRole("button", { name: `Choose ${name}` })).toBeVisible();
  expect(screen.getByText("$12 / month")).toBeVisible();
  expect(screen.getByText("Popular")).toBeVisible();
});

test("choosing a plan confirms it and moves setup along", async () => {
  render(<Plans />);
  expect(screen.getByRole("progressbar", { name: "Setup" }).node.a.value).toBe("33");
  await user.click(screen.getByRole("button", { name: "Choose Pro" }));
  const alert = screen.getByRole("alert");
  expect(within(alert).getByText("You're on Pro.")).toBeVisible();
  expect(screen.getByRole("progressbar", { name: "Setup" }).node.a.value).toBe("66");
  expect("disabled" in screen.getByRole("button", { name: "Choose Pro" }).node.a).toBe(true);
  expect("disabled" in screen.getByRole("button", { name: "Choose Free" }).node.a).toBe(false);
});

test("the confirmation can be dismissed", async () => {
  render(<Plans />);
  await user.click(screen.getByRole("button", { name: "Choose Team" }));
  await user.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(screen.queryByRole("alert")).toBeNull();
});
