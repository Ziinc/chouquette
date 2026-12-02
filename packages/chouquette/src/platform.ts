// Platform calls (clipboard, windows, menus, the app), as Promises: each is a
// `{"call", "ref", "args"}` request the host answers with a `reply` event.
import { getHost, type Transport } from "./host";
import type { HostEvent } from "./wire";

type Pending = { resolve(value: unknown): void; reject(error: Error): void };
type Listener = (event: never) => void;
type State = {
  next: number;
  pending: Map<number, Pending>;
  /** Menu bar items, and context menus' and the tray's, by id. */
  menu: Map<string, () => void>;
  popup: Map<string, () => void>;
  shortcuts: Map<string, () => void>;
  /** App-wide events (`window`, `open`, `tray`, `instance`), by type. */
  listeners: Map<string, Set<Listener>>;
  appState: AppState;
};

const states = new WeakMap<Transport, State>();

function state(host: Transport): State {
  let s = states.get(host);
  if (!s) {
    const created: State = {
      next: 1, pending: new Map(), menu: new Map(), popup: new Map(), shortcuts: new Map(), listeners: new Map(), appState: "active",
    };
    host.onEvent((event: HostEvent & { ref?: number; result?: unknown; error?: string; keys?: string }) => {
      if (event.type === "reply" && typeof event.ref === "number") {
        const pending = created.pending.get(event.ref);
        created.pending.delete(event.ref);
        if (event.error) pending?.reject(new Error(event.error));
        else pending?.resolve(event.result);
        return;
      }
      if (event.type === "menu" && event.event) (created.menu.get(event.event) ?? created.popup.get(event.event))?.();
      if (event.type === "shortcut" && event.keys) created.shortcuts.get(event.keys)?.();
      // A phone app goes to the background and back.
      if (event.type === "window" && (event.event === "suspended" || event.event === "resumed"))
        created.appState = event.event === "suspended" ? "background" : "active";
      created.listeners.get(event.type)?.forEach(listener => (listener as (e: unknown) => void)(event));
    });
    states.set(host, (s = created));
  }
  return s;
}

/** Listens to the host's events of `type`; returns how to stop. */
function on(type: string, listener: (event: never) => void): () => void {
  const s = state(getHost());
  let set = s.listeners.get(type);
  if (!set) s.listeners.set(type, (set = new Set()));
  set.add(listener);
  return () => void set.delete(listener);
}

/** Calls the platform: `name` with `args`; resolves with the host's result. */
export function call<T = unknown>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  return callOn<T>(getHost(), name, args);
}

/** `call`, on a given transport (a root's own). */
export function callOn<T = unknown>(host: Transport, name: string, args: Record<string, unknown> = {}): Promise<T> {
  const s = state(host);
  const ref = s.next++;
  return new Promise<T>((resolve, reject) => {
    s.pending.set(ref, { resolve: resolve as (v: unknown) => void, reject });
    host.call(JSON.stringify({ call: name, ref, args }));
  });
}

const defined = (args: Record<string, unknown>) => Object.fromEntries(Object.entries(args).filter(([, v]) => v !== undefined));

export const clipboard = {
  read: () => call<string | null>("clipboard.read"),
  write: (text: string) => call<null>("clipboard.write", { text }),
};

export type Appearance = "light" | "dark";

export const app = {
  appearance: () => call<Appearance>("app.appearance"),
  openUrl: (url: string) => call<null>("app.open_url", { url }),
  /** Exits the process with `code` once the host has replied. */
  exit: (code?: number) => call<null>("app.exit", defined({ code })),
  /** Starts the app again. */
  restart: () => call<null>("app.restart"),
  /** The app's folders: where to keep data, caches and logs; `null` where the platform has none. */
  paths: () => call<AppPaths>("app.paths"),
  /** The OS, architecture, locale, and the app's own name, version and identifier. */
  info: () => call<AppInfo>("app.info"),
  /** Runs `listener` with the URLs the app is opened with (deep links; files on macOS). */
  onOpen: (listener: (urls: string[]) => void) => on("open", ((e: { urls: string[] }) => listener(e.urls)) as Listener),
  /** Runs `listener` when the app is started again while running (`single_instance`). */
  onInstance: (listener: (start: { args: string[]; cwd: string }) => void) =>
    on("instance", ((e: { args: string[]; cwd: string }) => listener({ args: e.args, cwd: e.cwd })) as Listener),
};

export type AppState = "active" | "background";
export type AppPaths = Record<
  "data" | "local_data" | "config" | "cache" | "log" | "home" | "documents" | "downloads" | "pictures" | "temp" | "resources",
  string | null
>;
export type AppInfo = { os: string; arch: string; family: string; locale: string | null; name: string; version: string; identifier: string };

/** Whether the app is in front, or (on a phone) in the background; and how to hear it change. */
export const appState = {
  get: (): AppState => state(getHost()).appState,
  subscribe: (listener: () => void) => on("window", ((e: { event: string }) => {
    if (e.event === "suspended" || e.event === "resumed") listener();
  }) as Listener),
};

export type Bounds = { x?: number; y?: number; width?: number; height?: number };
export type WindowInfo = { title: string; x: number; y: number; width: number; height: number };

export const windows = {
  open: (window: number, opts: { title?: string; width?: number; height?: number } = {}) =>
    call<null>("window.open", defined({ window, ...opts })),
  close: (window: number) => call<null>("window.close", { window }),
  setTitle: (window: number, title: string) => call<null>("window.set_title", { window, title }),
  setBounds: (window: number, bounds: Bounds) => call<null>("window.set_bounds", defined({ window, ...bounds })),
  info: (window: number) => call<WindowInfo | null>("window.info", { window }),
  minimize: (window: number) => call<null>("window.minimize", { window }),
  maximize: (window: number) => call<null>("window.maximize", { window }),
  unmaximize: (window: number) => call<null>("window.unmaximize", { window }),
  focus: (window: number) => call<null>("window.focus", { window }),
  setFullscreen: (window: number, on = true) => call<null>("window.set_fullscreen", { window, on }),
  setAlwaysOnTop: (window: number, on = true) => call<null>("window.set_always_on_top", { window, on }),
  /** The smallest the user may make the window; neither for no minimum. */
  setMinSize: (window: number, size: { width?: number; height?: number } = {}) =>
    call<null>("window.set_min_size", defined({ window, ...size })),
  /** Closing the window then sends `close-requested` instead; `windows.close` still closes it. */
  preventClose: (window: number, on = true) => call<null>("window.prevent_close", { window, on }),
  /** Runs `listener` on `window`'s `event`; returns how to stop. */
  on<E extends WindowEventName>(window: number, event: E, listener: (e: WindowEvent<E>) => void) {
    return on("window", ((e: { window: number; event: string }) => {
      if (e.window === window && e.event === event) listener(e as never);
    }) as Listener);
  },
};

export type WindowEventName = "resized" | "moved" | "focused" | "blurred" | "close-requested" | "closed" | "drop" | "suspended" | "resumed";
export type WindowEvent<E extends WindowEventName = WindowEventName> = { window: number; event: E } & (E extends "resized"
  ? { width: number; height: number }
  : E extends "moved"
    ? { x: number; y: number }
    : E extends "drop"
      ? { paths: string[]; x: number; y: number }
      : unknown);

export type MenuItem = { id: string; label: string; keys?: string; onSelect?: () => void } | { separator: true };
export type Menu = { title: string; items: MenuItem[] };

/** A menu's items for the wire, with their `onSelect`s kept in `into`. */
function wireItems(items: MenuItem[], into: Map<string, () => void>) {
  return items.map(item => {
    if ("separator" in item) return item;
    const { onSelect, ...rest } = item;
    if (onSelect) into.set(item.id, onSelect);
    return rest;
  });
}

export const menu = {
  /** Sets the app's menu bar (desktop); an item's `onSelect` runs when it is chosen. */
  set(menus: Menu[]) {
    const s = state(getHost());
    s.menu.clear();
    return call<null>("menu.set", { menus: menus.map(m => ({ title: m.title, items: wireItems(m.items, s.menu) })) });
  },
  /** Shows a context menu at the pointer in `window`; an item's `onSelect` runs when it is chosen. */
  popup(window: number, items: MenuItem[]) {
    const s = state(getHost());
    s.popup.clear();
    return call<null>("menu.popup", { window, items: wireItems(items, s.popup) });
  },
};

export type DialogKind = "info" | "warning" | "error";
export type FileFilter = { name: string; extensions: string[] };

export const dialog = {
  /** A message box with an OK button. */
  message: (message: string, opts: { title?: string; kind?: DialogKind; ok?: string } = {}) =>
    call<null>("dialog.message", defined({ title: opts.title, message, kind: opts.kind, ok: opts.ok })),
  /** Asks yes or no: `true` when the user chose `ok`. */
  confirm: (message: string, opts: { title?: string; kind?: DialogKind; ok?: string; cancel?: string } = {}) =>
    call<boolean>("dialog.confirm", defined({ title: opts.title, message, kind: opts.kind, ok: opts.ok, cancel: opts.cancel })),
  /** Picks files or a folder: a path, several with `multiple`, or `null` when cancelled. */
  open: (opts: { title?: string; multiple?: boolean; directory?: boolean; filters?: FileFilter[]; defaultPath?: string } = {}) =>
    call<string | string[] | null>(
      "dialog.open",
      defined({ title: opts.title, multiple: opts.multiple, directory: opts.directory, filters: opts.filters, default_path: opts.defaultPath }),
    ),
  /** Picks where to save: a path, or `null` when cancelled. */
  save: (opts: { title?: string; defaultName?: string; defaultPath?: string; filters?: FileFilter[] } = {}) =>
    call<string | null>(
      "dialog.save",
      defined({ title: opts.title, default_name: opts.defaultName, default_path: opts.defaultPath, filters: opts.filters }),
    ),
};

export type Permission = "granted" | "denied" | "prompt" | "promptWithRationale";

export const notification = {
  send: (title: string, opts: { body?: string } = {}) => call<null>("notification.send", defined({ title, body: opts.body })),
  permission: () => call<Permission>("notification.permission"),
  requestPermission: () => call<Permission>("notification.request_permission"),
};

export const tray = {
  /** Shows (or changes) the tray icon (a PNG; the app's own by default); its items' `onSelect`s run when chosen. Desktop only. */
  set(opts: { icon?: string; tooltip?: string; items?: MenuItem[] } = {}) {
    const s = state(getHost());
    const items = opts.items && wireItems(opts.items, s.menu);
    return call<null>("tray.set", defined({ icon: opts.icon, tooltip: opts.tooltip, items }));
  },
  remove: () => call<null>("tray.remove"),
  /** Runs `listener` when the tray icon is clicked or double-clicked. */
  onClick: (listener: (kind: "click" | "double-click") => void) =>
    on("tray", ((e: { event: "click" | "double-click" }) => listener(e.event)) as Listener),
};

export const shortcut = {
  /** A global shortcut: `run` runs when `keys` are pressed, even with the app in the background. */
  register(keys: string, run: () => void) {
    state(getHost()).shortcuts.set(keys, run);
    return call<null>("shortcut.register", { keys });
  },
  unregister(keys: string) {
    state(getHost()).shortcuts.delete(keys);
    return call<null>("shortcut.unregister", { keys });
  },
};

/** Phones only. */
export const haptics = {
  /** For `duration` ms (default 300). */
  vibrate: (duration?: number) => call<null>("haptics.vibrate", defined({ duration })),
  impact: (style?: "light" | "medium" | "heavy" | "soft" | "rigid") => call<null>("haptics.impact", defined({ style })),
  notification: (kind?: "success" | "warning" | "error") => call<null>("haptics.notification", defined({ kind })),
  selection: () => call<null>("haptics.selection"),
};

export type Position = {
  latitude: number; longitude: number; accuracy: number; altitude: number | null; speed: number | null; heading: number | null; timestamp: number;
};

/** Phones only, in a host built with levain's `geolocation` feature. */
export const location = {
  current: (opts: { highAccuracy?: boolean } = {}) => call<Position>("location.current", defined({ high_accuracy: opts.highAccuracy })),
  permission: () => call<Permission>("location.permission"),
  requestPermission: () => call<Permission>("location.request_permission"),
};

export type Update = { version: string; current_version: string; date: string | null; notes: string | null };

/** Desktop updates, from the `updater` in `chouquette.json`. */
export const updates = {
  /** The newer version, if there is one. */
  check: () => call<Update | null>("update.check"),
  /** Downloads and installs it; `app.restart` then runs it. */
  install: () => call<Update | null>("update.install"),
};

export type CliMatches = {
  args: Record<string, { value: unknown; occurrences: number }>;
  subcommand: { name: string; matches: CliMatches } | null;
};

export const cli = {
  /** The parsed command line, for an app whose chouquette.json declares a `cli`. */
  matches: () => call<CliMatches>("cli.matches"),
};

export type OS = "linux" | "macos" | "windows" | "ios" | "android";

/** The OS the host sets; headless (in tests), this machine's. */
function currentOS(): OS {
  const set = (globalThis as { __chouquette_platform?: OS }).__chouquette_platform;
  if (set) return set;
  const node = (globalThis as { process?: { platform?: string } }).process?.platform ?? "linux";
  return (({ darwin: "macos", win32: "windows" }) as Record<string, OS>)[node] ?? (node as OS);
}

/** The OS the app runs on, as React Native's Platform has it. */
export const Platform = {
  get OS(): OS {
    return currentOS();
  },
  /** Whether the app runs on a phone (iOS or Android). */
  get isPhone(): boolean {
    const os = currentOS();
    return os === "ios" || os === "android";
  },
  /** The value for this OS, else for a phone or desktop, else `default`. */
  select<T>(values: Partial<Record<OS | "phone" | "desktop" | "default", T>>): T | undefined {
    const os = currentOS();
    if (os in values) return values[os];
    const kind = os === "ios" || os === "android" ? "phone" : "desktop";
    return kind in values ? values[kind] : values.default;
  },
};
