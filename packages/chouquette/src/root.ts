import { createElement, type ReactNode } from "react";
import { ConcurrentRoot, DiscreteEventPriority } from "react-reconciler/constants.js";
import { type Binding, type RootApi, RootContext } from "./context";
import { syntheticEvent } from "./events";
import { getHost, type Transport } from "./host";
import { type RootContainer, type RowsContainer, getPriority, reconciler, rootNode as wireRoot, serialize, setPriority } from "./host-config";
import { type Appearance, callOn } from "./platform";
import { handlersFor } from "./props";
import type { HostEvent, Node } from "./wire";

export type { Transport } from "./host";

export type Root = { render(children: ReactNode): void; unmount(): void };

/** Theme tokens, named in classes as `bg-<token>`: one colour, or one per appearance. */
export type Theme = Record<string, string | { light: string; dark: string }>;

export type RootOptions = { window: number; theme?: Theme };

const checked = new WeakSet<Transport>();

/** Sends the app's component sets (`chouquette build` defines them) to the host, once. */
function checkComponents(transport: Transport) {
  const sets = (globalThis as { __chouquette_components?: Record<string, string> }).__chouquette_components;
  if (!sets || checked.has(transport)) return;
  checked.add(transport);
  if (transport.checkComponents?.(JSON.stringify(sets)) === false)
    console.error("chouquette: the host's native component sets differ from the app's; rebuild against this host");
}

/**
 * Renders an app: `render(<App />)` draws it in the app's first window;
 * `theme` defines its colour tokens. `createRoot` is for other windows.
 */
export function render(ui: ReactNode, { window = 0, theme }: { window?: number; theme?: Theme } = {}): Root {
  const root = createRoot({ window, theme });
  root.render(ui);
  return root;
}

/** A root in `window`: what `render` uses, for apps with several windows. */
export function createRoot({ window, theme }: RootOptions, transport: Transport = getHost()): Root {
  checkComponents(transport);
  let sent = false;
  let full = false;
  let appearance: Appearance = "light";
  let keymapSent = "[]";
  const errors: unknown[] = [];
  const bindings = new Map<string, Binding>();
  const appearanceListeners = new Set<() => void>();
  const lists = new Map<string, RowsContainer>();

  const send = (message: unknown) => transport.send(window, JSON.stringify(message));
  const rootNode = (): Node => wireRoot(container);
  const keymap = () =>
    [...bindings].map(([action, b]) => (b.context ? { keys: b.keys, action, context: b.context } : { keys: b.keys, action }));
  const tokens = (t: Theme) =>
    Object.fromEntries(Object.entries(t).map(([k, v]) => [k, typeof v === "string" ? v : v[appearance]]));

  function frame() {
    const km = keymap();
    keymapSent = JSON.stringify(km);
    full = false;
    send({ root: rootNode(), ...(theme && { theme: tokens(theme) }), ...(km.length && { keymap: km }) });
  }
  const sendRows = (rows: RowsContainer) =>
    send({ rows: { id: rows.id, start: rows.start, rows: rows.children.map(serialize) } });

  const container: RootContainer = {
    kind: "root",
    children: [],
    ops: [],
    dirty: new Set(),
    nextId: 1,
    handlers: new Map(),
    commit(ops, rows) {
      if (!sent) {
        if (!container.children[0]) return;
        sent = true;
        frame();
      } else if (full || JSON.stringify(keymap()) !== keymapSent) frame();
      else if (ops.length) send({ patch: ops });
      rows.forEach(sendRows);
    },
  };

  const api: RootApi = {
    window,
    bind: (action, binding) => void bindings.set(action, binding),
    unbind: action => void bindings.delete(action),
    appearance: () => appearance,
    subscribeAppearance(listener) {
      appearanceListeners.add(listener);
      return () => void appearanceListeners.delete(listener);
    },
    rows(id) {
      let rows = lists.get(id);
      if (!rows) lists.set(id, (rows = { kind: "rows", id, start: 0, children: [], root: container }));
      return rows;
    },
    discrete: fn => discrete(fn),
  };

  let flushing = 0;
  // Errors in a render or event the caller waits on are thrown to it; any
  // other render's (a transition, an update after a fetch) are reported.
  const onError = (error: unknown) => {
    if (flushing) errors.push(error);
    else console.error("chouquette: uncaught error in a render:", error);
  };
  // In development an uncaught error also shows on screen, where React has
  // just emptied the window: after this commit, or this flush if in one.
  let crash: unknown;
  const onUncaught = (error: unknown) => {
    onError(error);
    if (process.env.NODE_ENV === "production") return;
    crash = error;
    if (!flushing) queueMicrotask(showCrash);
  };
  const showCrash = () => {
    if (crash === undefined) return;
    send({ root: errorNode(crash) });
    crash = undefined;
  };
  const fiberRoot = reconciler.createContainer(
    container, ConcurrentRoot, null, false, null, "", onUncaught, onError, onError, () => {}, null,
  );

  const flush = (fn: () => void) => {
    flushing++;
    try {
      fn();
      reconciler.flushSyncWork();
    } finally {
      flushing--;
    }
    // A binding added or removed without a commit, or a theme change.
    if (sent && (full || JSON.stringify(keymap()) !== keymapSent)) frame();
    showCrash();
    if (errors.length) throw errors.splice(0)[0];
  };

  const discrete = (fn: () => void) => {
    const previous = getPriority();
    setPriority(DiscreteEventPriority);
    try {
      flush(fn);
    } finally {
      setPriority(previous);
    }
  };

  transport.onEvent(event => {
    if (event.window !== window) return;
    switch (event.type) {
      // The host couldn't apply a patch: it gets the whole frame.
      case "resync":
        if (sent) {
          frame();
          lists.forEach(rows => rows.children.length && sendRows(rows));
        }
        return;
      case "appearance": {
        const next = (event as { appearance?: string }).appearance === "dark" ? "dark" : "light";
        if (next === appearance) return;
        appearance = next;
        if (theme) full = true;
        return discrete(() => appearanceListeners.forEach(l => l()));
      }
      case "action": {
        const binding = bindings.get((event as { action?: string }).action ?? "");
        return binding && discrete(() => binding.run.current());
      }
    }
    const inst = event.event ? container.handlers.get(event.event) : undefined;
    if (!inst) return;
    const calls = handlersFor(inst.type, event.type, inst.props).filter(([prop]) => typeof inst.props[prop] === "function");
    const link = inst.type === "a" && event.type === "click" && typeof inst.props.href === "string";
    if (!calls.length && !link) return;
    discrete(() => {
      let prevented = false;
      for (const [prop, type] of calls) {
        const handler = inst.props[prop] as (e: unknown) => void;
        if (type === "rows") handler(event);
        else if (type === "action") handler(syntheticEvent("submit", event, inst).formData);
        else {
          const e = syntheticEvent(type, event, inst);
          handler(e);
          prevented ||= e.defaultPrevented;
        }
      }
      if (link && !prevented) follow(inst.props.href as string);
    });
  });

  /**
   * A link's default action: a URL with a scheme (https:, mailto:) opens in
   * the system's app for it; an app path goes to Next's router, where the
   * app has one.
   */
  function follow(href: string) {
    if (/^[a-z][a-z\d+.-]*:/i.test(href)) {
      void callOn(transport, "app.open_url", { url: href }).catch(error => console.error("chouquette: opening", href, error));
      return;
    }
    (globalThis as { next?: { router?: { push(href: string): void } } }).next?.router?.push(href);
  }

  const render = (children: ReactNode) =>
    flush(() => reconciler.updateContainerSync(createElement(RootContext.Provider, { value: api }, children), fiberRoot, null, null));

  return { render, unmount: () => flush(() => reconciler.updateContainerSync(null, fiberRoot, null, null)) };
}

/**
 * React Native's red box, as a window's tree: the error, the top of its
 * stack, and how to carry on.
 */
function errorNode(error: unknown): Node {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  // V8's stack starts with the message; QuickJS's with the first frame.
  const stack = error instanceof Error && error.stack
    ? error.stack.split("\n").map(l => l.trim()).filter(l => l.startsWith("at ")).slice(0, 12)
    : [];
  const line = (text: string, cls: string): Node => ({ t: "text", a: { class: cls }, c: [text] });
  return {
    t: "div",
    a: { class: "size-full flex-col gap-2 p-6 overflow-y-auto bg-[#b91c1c] text-[#ffffff]", role: "alert" },
    c: [
      line(message, "text-lg font-bold"),
      ...stack.map(l => line(l, "text-xs")),
      line("Fix the error and save: chouquette dev reloads the app.", "text-sm pt-4"),
    ],
  };
}
