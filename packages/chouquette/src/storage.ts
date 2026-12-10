// localStorage, kept by the host: a JSON file in the app's data folder that
// the runtime reads and writes (`__chouquette_host.storage`).

/** How the host keeps the storage: the file's text, and writing it. */
export type Backing = { load(): string | null; save(text: string): void };

function parse(text: string | null): Map<string, string> {
  try {
    const data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    return new Map(Object.entries(data).map(([k, v]) => [k, String(v)]));
  } catch {
    // A corrupt file loses its contents rather than the app.
    return new Map();
  }
}

/** A Web Storage `Storage` over `backing`, saved on every change. */
export function createStorage(backing: Backing): Storage {
  const items = parse(backing.load());
  const save = () => backing.save(JSON.stringify(Object.fromEntries(items)));
  const api = {
    get length() {
      return items.size;
    },
    key: (index: number) => [...items.keys()][index] ?? null,
    getItem: (key: string) => items.get(String(key)) ?? null,
    setItem(key: string, value: string) {
      items.set(String(key), String(value));
      save();
    },
    removeItem(key: string) {
      if (items.delete(String(key))) save();
    },
    clear() {
      items.clear();
      save();
    },
  };
  // `localStorage.theme`, as browsers allow, for anything not a method.
  return new Proxy(api, {
    get: (target, prop, receiver) =>
      typeof prop === "symbol" || prop in target ? Reflect.get(target, prop, receiver) : (items.get(prop) ?? undefined),
    set(target, prop, value) {
      if (typeof prop === "symbol" || prop in target) return false;
      target.setItem(prop, value);
      return true;
    },
    deleteProperty(target, prop) {
      if (typeof prop !== "symbol") target.removeItem(prop);
      return true;
    },
    has: (target, prop) => prop in target || (typeof prop === "string" && items.has(prop)),
    ownKeys: () => [...items.keys()],
    getOwnPropertyDescriptor: (_target, prop) =>
      typeof prop === "string" && items.has(prop) ? { value: items.get(prop), enumerable: true, configurable: true, writable: true } : undefined,
  }) as unknown as Storage;
}

/** Makes `scope.localStorage` the host's storage, where the host keeps one. */
export function installStorage(scope: object) {
  const backing = (scope as { __chouquette_host?: { storage?: Backing } }).__chouquette_host?.storage;
  if (!backing) return;
  Object.defineProperty(scope, "localStorage", { value: createStorage(backing), configurable: true, enumerable: true, writable: false });
}
