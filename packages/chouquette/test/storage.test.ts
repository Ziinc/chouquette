// localStorage, as browsers have it, kept by the host: one JSON file in the
// app's data folder, saved on every change.
import { Window } from "happy-dom";
import { afterEach, expect, test } from "vitest";
import { createStorage, installStorage } from "../src/storage";

function backing(initial: string | null = null) {
  const saved: string[] = [];
  return { saved, store: { load: () => initial, save: (text: string) => void saved.push(text) } };
}

test("the Web Storage API, saved on every change", () => {
  const { saved, store } = backing();
  const storage = createStorage(store);
  expect(storage.length).toBe(0);
  storage.setItem("theme", "dark");
  storage.setItem("count", 3 as unknown as string);
  expect(storage.getItem("theme")).toBe("dark");
  expect(storage.getItem("count")).toBe("3");
  expect(storage.getItem("missing")).toBeNull();
  expect(storage.length).toBe(2);
  expect(storage.key(0)).toBe("theme");
  expect(storage.key(5)).toBeNull();
  storage.removeItem("theme");
  expect(JSON.parse(saved.at(-1)!)).toEqual({ count: "3" });
  storage.clear();
  expect(storage.length).toBe(0);
  expect(JSON.parse(saved.at(-1)!)).toEqual({});
});

test("what was saved is there on the next start, and property access works as in a browser", () => {
  const storage = createStorage(backing('{"theme":"dark"}').store);
  expect(storage.getItem("theme")).toBe("dark");
  const loose = storage as unknown as Record<string, string>;
  expect(loose.theme).toBe("dark");
  loose.lang = "fr";
  expect(storage.getItem("lang")).toBe("fr");
  expect(Object.keys(storage)).toEqual(["theme", "lang"]);
});

test("a corrupt file starts empty instead of throwing", () => {
  expect(createStorage(backing("{not json").store).length).toBe(0);
});

const g = globalThis as { __chouquette_host?: unknown; localStorage?: unknown };
const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
afterEach(() => {
  delete g.__chouquette_host;
  if (before) Object.defineProperty(globalThis, "localStorage", before);
  else delete g.localStorage;
});

test("installed as localStorage where the host keeps storage", () => {
  const { store } = backing('{"a":"1"}');
  g.__chouquette_host = { storage: store };
  installStorage(globalThis);
  expect((globalThis as unknown as { localStorage: Storage }).localStorage.getItem("a")).toBe("1");
});

test("left alone where it does not", () => {
  g.__chouquette_host = {};
  const existing = { mine: true };
  Object.defineProperty(globalThis, "localStorage", { value: existing, configurable: true, writable: true });
  installStorage(globalThis);
  expect(g.localStorage).toBe(existing);
});

test("replaces a happy-dom window's own, where Next's client runs", () => {
  const window = new Window();
  const { saved, store } = backing('{"seen":"1"}');
  Object.assign(window, { __chouquette_host: { storage: store } });
  installStorage(window);
  expect(window.localStorage.getItem("seen")).toBe("1");
  window.localStorage.setItem("seen", "2");
  expect(saved).toEqual(['{"seen":"2"}']);
  window.happyDOM.close();
});
