// TanStack Start support: the Vite plugin's react-dom swap and the page
// rewrite the runner makes before happy-dom loads it.
import { createRequire } from "node:module";
import { expect, test } from "vitest";
import { chouquette } from "../start/vite.mjs";
import { classic, isStartApp } from "../cli/start.mjs";

const { classicScripts } = createRequire(import.meta.url)("../start/run.cjs") as { classicScripts: (html: string) => string };

/** The plugin's resolveId in an environment, resolving swaps by name. */
function resolveIn(environment: string, id: string) {
  const plugin = chouquette() as any;
  const context = { environment: { name: environment }, resolve: async (to: string) => ({ id: `/resolved/${to}` }) };
  return plugin.resolveId.call(context, id, "/app/src/client.tsx", {});
}

test("the client's react-dom is chouquette's; the server keeps React's", async () => {
  expect(await resolveIn("client", "react-dom")).toEqual({ id: "/resolved/@chouquette/react-dom" });
  expect(await resolveIn("client", "react-dom/client")).toEqual({ id: "/resolved/@chouquette/react-dom/client" });
  expect(await resolveIn("ssr", "react-dom")).toBeNull();
  expect(await resolveIn("client", "react")).toBeNull();
});

test("one React, and a server bundle that needs no node_modules", () => {
  const config = (chouquette() as any).config();
  expect(config.resolve.dedupe).toEqual(["react", "react-dom"]);
  expect(config.ssr.noExternal).toBe(true);
});

test("the page loads the classic builds of its module scripts, with no module preloads", () => {
  const page =
    '<head><link rel="modulepreload" href="/assets/index-A.js" fetchPriority="low"/></head>' +
    '<body><script type="module" async="" src="/assets/index-A.js"></script></body>';
  expect(classicScripts(page)).toBe('<head></head><body><script async="" src="/assets/index-A.classic.js"></script></body>');
  expect(classic("/assets/index-A.js")).toBe("/assets/index-A.classic.js");
});

test("a Start app is one that depends on @tanstack/react-start", () => {
  const dir = import.meta.dirname;
  expect(isStartApp(`${dir}/../../../examples/tanstack-start`)).toBe(true);
  expect(isStartApp(`${dir}/../../../examples/next-nav`)).toBe(false);
});
