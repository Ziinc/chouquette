// In development, an uncaught error shows on screen, as React Native's red
// box does, instead of an empty window; release builds only log it.
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { createRoot } from "../src/root";
import type { HostEvent, Node } from "../src/wire";

function Boom() {
  const [broken, setBroken] = useState(false);
  if (broken) throw new Error("the counter broke");
  return <button onClick={() => setBroken(true)}>break</button>;
}

function mount() {
  const frames: { root?: Node }[] = [];
  let emit: (e: HostEvent) => void = () => {};
  createRoot({ window: 0 }, { send: (_w, json) => frames.push(JSON.parse(json)), onEvent: l => (emit = l), call() {} }).render(<Boom />);
  const id = (frames[0].root as { a: Record<string, string> }).a["phx-click"];
  return { frames, click: () => emit({ type: "click", window: 0, event: id, values: {} } as HostEvent) };
}

const text = (node: unknown): string => JSON.stringify(node);

afterEach(() => vi.unstubAllEnvs());

test("an error in a render shows its message and stack", () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  const { frames, click } = mount();
  expect(() => click()).toThrow("the counter broke");
  spy.mockRestore();
  const shown = [...frames].reverse().find(f => f.root !== undefined)!.root;
  expect(text(shown)).toContain("the counter broke");
  // The frame that threw comes first.
  expect(text(shown)).toMatch(/"at Boom \(/);
  expect(text(shown)).toContain("save");
});

test("a release build only logs it", () => {
  vi.stubEnv("NODE_ENV", "production");
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  const { frames, click } = mount();
  expect(() => click()).toThrow("the counter broke");
  spy.mockRestore();
  expect(text(frames)).not.toContain("the counter broke");
});
