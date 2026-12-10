import { render, screen, user } from "chouquette/test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Timer } from "./timer";

beforeEach(() => vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] }));
afterEach(() => {
  vi.useRealTimers();
  delete (globalThis as { __chouquette_platform?: string }).__chouquette_platform;
});

/** `seconds` of the clock, then the renders and calls they cause. */
async function pass(seconds: number) {
  vi.advanceTimersByTime(seconds * 1000);
  for (let i = 0; i < 5; i++) await new Promise(resolve => setTimeout(resolve, 0));
}

test("counts down from the chosen length, pauses and resets", async () => {
  render(<Timer />);
  expect(screen.getByText("25:00")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "5 min" }));
  expect(screen.getByText("05:00")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Start" }));
  await pass(61);
  expect(screen.getByText("03:59")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Pause" }));
  await pass(30);
  expect(screen.getByText("03:59")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Reset" }));
  expect(screen.getByText("05:00")).toBeVisible();
});

test("on a desktop, the tray shows the time left; the end is a notification", async () => {
  (globalThis as { __chouquette_platform?: string }).__chouquette_platform = "linux";
  const { host } = render(<Timer />);
  await user.click(screen.getByRole("button", { name: "5 min" }));
  await user.click(screen.getByRole("button", { name: "Start" }));
  await pass(1);
  expect(host.calls.filter(c => c.call === "tray.set").at(-1)?.args).toEqual({ tooltip: "Focus: 04:59 left" });

  await pass(299);
  expect(screen.getByText("Done")).toBeVisible();
  expect(host.calls.filter(c => c.call.startsWith("notification."))).toEqual([
    { call: "notification.permission", args: {} },
    { call: "notification.send", args: { title: "Time's up", body: "5 minutes of focus done." } },
  ]);
  expect(host.calls.filter(c => c.call === "tray.set").at(-1)?.args).toEqual({ tooltip: "Focus" });
  expect(host.calls.some(c => c.call.startsWith("haptics."))).toBe(false);
});

test("on a phone, no tray: the end also buzzes; permission is asked for once", async () => {
  (globalThis as { __chouquette_platform?: string }).__chouquette_platform = "android";
  const { host } = render(<Timer />);
  host.answers["notification.permission"] = "prompt";
  await user.click(screen.getByRole("button", { name: "5 min" }));
  await user.click(screen.getByRole("button", { name: "Start" }));
  await pass(300);
  expect(host.calls.map(c => c.call).filter(c => !c.startsWith("app."))).toEqual([
    "notification.permission",
    "notification.request_permission",
    "notification.send",
    "haptics.notification",
  ]);
});
