// `npm create chouquette <dir>`: copies template/ into <dir>, named after it.
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

/**
 * Creates an app in `dir` on chouquette `version` (create-chouquette's own,
 * as a release versions them together).
 * @param {{ dir: string, version: string }} options
 */
export function create({ dir, version }) {
  const out = resolve(dir);
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty`);
  const title = basename(out);
  const name = title.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[-.]+|-+$/g, "") || "app";
  cpSync(join(import.meta.dirname, "template"), out, { recursive: true });
  // npm leaves .gitignore out of packages: the template's is `gitignore`.
  renameSync(join(out, "gitignore"), join(out, ".gitignore"));
  const fill = (/** @type {string} */ file) => {
    const path = join(out, file);
    const text = readFileSync(path, "utf8")
      .replaceAll("{{name}}", name)
      .replaceAll("{{title}}", title)
      .replaceAll("{{identifier}}", `com.example.${name.replace(/[^a-z0-9]/g, "")}`)
      .replaceAll("{{version}}", version);
    writeFileSync(path, text);
  };
  fill("package.json");
  fill("chouquette.json");
  return out;
}
