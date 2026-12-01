#!/usr/bin/env node
// npm create chouquette <dir>
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { create } from "../create.mjs";

const dir = process.argv[2];
if (!dir) {
  console.error("usage: npm create chouquette <dir>");
  process.exit(2);
}
const { version } = JSON.parse(readFileSync(join(import.meta.dirname, "../package.json"), "utf8"));
try {
  const out = create({ dir, version });
  const cd = relative(process.cwd(), out) || ".";
  console.log(`Created ${out}.\n\n  cd ${cd}\n  npm install\n  npm run dev     # the app, reloading as you edit\n  npm test        # its headless tests\n`);
} catch (error) {
  console.error(String(error instanceof Error ? error.message : error));
  process.exit(1);
}
