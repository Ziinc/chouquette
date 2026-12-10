// The host's app-wide events (levain's events.json): window events, deep
// links, the tray, global shortcuts, menu items and a second start reach the
// app's listeners and hooks.
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { createRoot } from "../src/root";
import { setHost } from "../src/host";
import { useAppState, useWindowEvent } from "../src/hooks";
import { app, menu, shortcut, tray, windows } from "../src/platform";
import type { HostEvent, Node } from "../src/wire";
import events from "./fixtures/events.json";

const fixture = (name: string) => (events as { name: string; json: HostEvent }[]).find(e => e.name === name)!.json;

let emit: (e: HostEvent) => void = () => {};
afterEach(() => setHost(undefined));
function host(frames: { root?: Node }[] = []) {
  setHost({ send: (_w, j) => void frames.push(JSON.parse(j)), onEvent: l => (emit = l), call() {} });
}

test("window events reach the window's listeners", () => {
  host();
  const resized = vi.fn();
  const other = vi.fn();
  const off = windows.on(0, "resized", resized);
  windows.on(1, "resized", other);
  emit(fixture("window resized"));
  expect(resized).toHaveBeenCalledWith(expect.objectContaining({ width: 640, height: 480 }));
  expect(other).not.toHaveBeenCalled();
  off();
  emit(fixture("window resized"));
  expect(resized).toHaveBeenCalledOnce();
});

test("deep links, a second start, the tray and shortcuts reach theirs", () => {
  host();
  const opened = vi.fn();
  const again = vi.fn();
  const clicked = vi.fn();
  const pressed = vi.fn();
  app.onOpen(opened);
  app.onInstance(again);
  tray.onClick(clicked);
  void shortcut.register("secondary-shift-k", pressed);
  emit(fixture("opened with a deep link"));
  emit(fixture("started again while running"));
  emit(fixture("tray icon double-clicked"));
  emit(fixture("global shortcut pressed"));
  expect(opened).toHaveBeenCalledWith(["myapp://open/42"]);
  expect(again).toHaveBeenCalledWith({ args: ["jobs", "--open", "report.csv"], cwd: "/home/ana" });
  expect(clicked).toHaveBeenCalledWith("double-click");
  expect(pressed).toHaveBeenCalledOnce();
});

test("a context menu's item runs its onSelect, beside the menu bar's", () => {
  host();
  const bar = vi.fn();
  const popup = vi.fn();
  void menu.set([{ title: "File", items: [{ id: "file.open", label: "Open", onSelect: bar }] }]);
  void menu.popup(0, [{ id: "copy", label: "Copy", onSelect: popup }]);
  emit(fixture("menu"));
  emit({ type: "menu", window: 0, event: "copy" } as HostEvent);
  expect(bar).toHaveBeenCalledOnce();
  expect(popup).toHaveBeenCalledOnce();
});

test("useAppState follows a phone app to the background and back; useWindowEvent hears its window", () => {
  const frames: { root?: Node }[] = [];
  host(frames);
  const seen: string[] = [];
  function App() {
    const state = useAppState();
    const [size, setSize] = useState("?");
    useWindowEvent("resized", e => setSize(`${e.width}x${e.height}`));
    seen.push(`${state} ${size}`);
    return <p>{state}</p>;
  }
  createRoot({ window: 0 }).render(<App />);
  emit(fixture("phone app suspended"));
  emit(fixture("window resized"));
  emit(fixture("phone app resumed"));
  expect(seen).toEqual(["active ?", "background ?", "background 640x480", "active 640x480"]);
});
