// Platform, as React Native has it: the OS the app runs on, from the host.
import { afterEach, expect, test } from "vitest";
import { Platform } from "../src/platform";

afterEach(() => {
  delete (globalThis as { __chouquette_platform?: string }).__chouquette_platform;
});

test("Platform.OS is the host's", () => {
  (globalThis as { __chouquette_platform?: string }).__chouquette_platform = "android";
  expect(Platform.OS).toBe("android");
  expect(Platform.isPhone).toBe(true);
});

test("headless, it is this machine's OS", () => {
  const os = { darwin: "macos", win32: "windows" }[process.platform as string] ?? process.platform;
  expect(Platform.OS).toBe(os);
  expect(Platform.isPhone).toBe(false);
});

test("Platform.select picks the OS's value, else a phone's or desktop's, else default", () => {
  (globalThis as { __chouquette_platform?: string }).__chouquette_platform = "ios";
  expect(Platform.select({ ios: 1, android: 2, default: 3 })).toBe(1);
  expect(Platform.select({ phone: "p", desktop: "d" })).toBe("p");
  expect(Platform.select({ android: 2, default: 3 })).toBe(3);
  expect(Platform.select({ android: 2 })).toBeUndefined();
  (globalThis as { __chouquette_platform?: string }).__chouquette_platform = "windows";
  expect(Platform.select({ phone: "p", desktop: "d" })).toBe("d");
});
