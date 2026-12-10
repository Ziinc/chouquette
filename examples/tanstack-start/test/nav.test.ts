// TanStack Start in the Node runtime, headless: `chouquette build`, the
// launcher on this Node, and a click on the About link as the host sends it.
import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { build } from "chouquette/cli/build.mjs";

/** The phx-click of the `tag` labelled `text` in the frames sent so far. */
function clickId(frames: string[], text: string, tag = "a"): string | undefined {
  for (const json of frames.toReversed()) {
    const found = JSON.stringify(JSON.parse(json)).match(new RegExp(`"t":"${tag}","a":\\{[^}]*"phx-click":"(h\\d+)"[^}]*\\},"c":\\["${text}"\\]`));
    if (found) return found[1];
  }
}

test("a Start app renders natively, calls its server functions in process, and its Link navigates", { timeout: 300_000 }, async () => {
  const out = mkdtempSync(join(tmpdir(), "tanstack-start-"));
  await build({ dir: join(import.meta.dirname, ".."), out });

  const frames: string[] = [];
  let emit: (event: unknown) => void = () => {};
  const host = { send: (_w: number, json: string) => void frames.push(json), call() {}, onEvent: (l: typeof emit) => (emit = l), checkComponents: () => true };
  (globalThis as any).__chouquette_host = host;
  const app = createRequire(join(out, "app.js"))("./app.js") as { started: Promise<{ close(): Promise<void> }> };
  const started = await app.started;
  try {
    await vi.waitFor(() => expect(frames.join("\n")).toContain('"Home"'), { timeout: 20_000 });
    // A server function: the client's fetch reaches the server in memory.
    const greet = clickId(frames, "Greet", "button");
    expect(greet).toBeDefined();
    emit({ type: "click", window: 0, event: greet, values: {} });
    await vi.waitFor(() => expect(frames.join("\n")).toContain(`Hello from Node ${process.versions.node.split(".")[0]}`), { timeout: 20_000 });

    const about = clickId(frames, "About");
    expect(about).toBeDefined();
    emit({ type: "click", window: 0, event: about, values: {} });
    await vi.waitFor(() => expect(frames.join("\n")).toContain("About us"), { timeout: 20_000 });
  } finally {
    await started.close();
    delete (globalThis as any).__chouquette_host;
  }
});
