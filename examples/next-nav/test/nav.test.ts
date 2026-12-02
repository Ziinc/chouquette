// next/link in the Next.js runtime, headless: `chouquette build`, the
// launcher on this Node, and a click on the About link as the host sends it.
import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { build } from "chouquette/cli/build.mjs";

/** The phx-click of the link labelled `text` in the frames sent so far. */
function linkId(frames: string[], text: string): string | undefined {
  for (const json of frames.toReversed()) {
    const found = JSON.stringify(JSON.parse(json)).match(new RegExp(`"t":"a","a":\\{[^}]*"phx-click":"(h\\d+)"[^}]*\\},"c":\\["${text}"\\]`));
    if (found) return found[1];
  }
}

test("next/link navigates to another page", { timeout: 300_000 }, async () => {
  const out = mkdtempSync(join(tmpdir(), "next-nav-"));
  await build({ dir: join(import.meta.dirname, ".."), out });

  const frames: string[] = [];
  let emit: (event: unknown) => void = () => {};
  const host = { send: (_w: number, json: string) => void frames.push(json), call() {}, onEvent: (l: typeof emit) => (emit = l), checkComponents: () => true };
  (globalThis as any).__chouquette_host = host;
  const app = createRequire(join(out, "app.js"))("./app.js") as { started: Promise<{ close(): Promise<void> }> };
  const started = await app.started;
  try {
    expect(frames.join("\n")).toContain('"Home"');
    const about = linkId(frames, "About");
    expect(about).toBeDefined();
    emit({ type: "click", window: 0, event: about, values: {} });
    await vi.waitFor(() => expect(frames.join("\n")).toContain("About us"), { timeout: 20_000 });
  } finally {
    await started.close();
    delete (globalThis as any).__chouquette_host;
  }
});
