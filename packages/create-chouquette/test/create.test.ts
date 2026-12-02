// `npm create chouquette <dir>`: a counter app with a headless test, named
// after its directory, on the chouquette this create-chouquette came with.
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { create } from "../create.mjs";

test("a new app: its files, named after its directory", () => {
  const dir = join(mkdtempSync(join(tmpdir(), "create-")), "My App");
  create({ dir, version: "1.2.3" });
  for (const f of ["package.json", "chouquette.json", "tsconfig.json", ".gitignore", "src/app.tsx", "src/counter.tsx", "src/counter.test.tsx"])
    expect(existsSync(join(dir, f)), f).toBe(true);
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  expect(pkg.name).toBe("my-app");
  expect(pkg.dependencies.chouquette).toBe("^1.2.3");
  expect(pkg.scripts).toMatchObject({ dev: "chouquette dev", build: "chouquette build", test: "vitest" });
  const config = JSON.parse(readFileSync(join(dir, "chouquette.json"), "utf8"));
  expect(config.identifier).toBe("com.example.myapp");
  expect(config.window.title).toBe("My App");
  expect(readFileSync(join(dir, "src/app.tsx"), "utf8")).toContain('import { render } from "chouquette"');
});

test("a directory with files in it is refused", () => {
  const dir = mkdtempSync(join(tmpdir(), "create-"));
  writeFileSync(join(dir, "keep.txt"), "");
  expect(() => create({ dir, version: "1.2.3" })).toThrow(/not empty/);
});
