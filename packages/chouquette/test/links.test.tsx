// Links, as a browser has them: a click on <a href> reaches onClick with the
// anchor as currentTarget (what next/link reads), then, unless prevented,
// opens a URL with a scheme in the system's app for it, or an app path in
// the router.
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { createRoot } from "../src/root";
import type { HostEvent, Node } from "../src/wire";

function mount(ui: ReactNode) {
  const frames: { root?: Node }[] = [];
  const calls: { call: string; args: Record<string, unknown> }[] = [];
  let emit: (e: HostEvent) => void = () => {};
  createRoot(
    { window: 0 },
    { send: (_w, json) => frames.push(JSON.parse(json)), onEvent: l => (emit = l), call: json => void calls.push(JSON.parse(json)) },
  ).render(ui);
  const root = frames[0].root as Exclude<Node, string | null>;
  const click = () => emit({ type: "click", window: 0, event: root.a["phx-click"], values: {} } as HostEvent);
  return { root, click, calls };
}

afterEach(() => {
  delete (globalThis as { next?: unknown }).next;
});

test("an outside link opens in the system's browser, with no onClick", () => {
  const { root, click, calls } = mount(<a href="https://vercel.com">Deploy</a>);
  expect(root.a["phx-click"]).toBeDefined();
  click();
  expect(calls.map(c => [c.call, c.args])).toEqual([["app.open_url", { url: "https://vercel.com" }]]);
});

test("onClick sees the anchor as currentTarget, as next/link reads it", () => {
  const seen = vi.fn();
  const { click } = mount(
    <a href="/about" target="_self" onClick={e => seen(e.currentTarget.nodeName, e.currentTarget.getAttribute("target"), e.currentTarget.hasAttribute("download"), e.currentTarget.getAttribute("rel"))}>
      About
    </a>,
  );
  click();
  expect(seen).toHaveBeenCalledWith("A", "_self", false, null);
});

test("a click is the primary button's, with no modifier keys, as routers check", () => {
  const seen = vi.fn();
  const { click } = mount(
    <a href="/about" onClick={e => seen(e.button, e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)}>
      About
    </a>,
  );
  click();
  expect(seen).toHaveBeenCalledWith(0, false);
});

test("a prevented click opens nothing", () => {
  const { click, calls } = mount(
    <a href="https://vercel.com" onClick={e => { e.preventDefault(); expect(e.defaultPrevented).toBe(true); }}>
      Deploy
    </a>,
  );
  click();
  expect(calls).toEqual([]);
});

test("an app path goes to Next's router, where there is one", () => {
  const push = vi.fn();
  (globalThis as { next?: unknown }).next = { router: { push } };
  const { click, calls } = mount(<a href="/about">About</a>);
  click();
  expect(push).toHaveBeenCalledWith("/about");
  expect(calls).toEqual([]);
});

test("a mailto: link opens in the system's app for it", () => {
  const { click, calls } = mount(<a href="mailto:hi@example.com" target="_blank">Mail</a>);
  click();
  expect(calls.map(c => c.args.url)).toEqual(["mailto:hi@example.com"]);
});
