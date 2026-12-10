// `chouquette build` for a TanStack Start app (one depending on
// @tanstack/react-start): Vite's build with chouquette's plugin added, then
// its server and client builds and the launcher, as the app the Node
// runtime runs.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import * as esbuild from "esbuild";
import { chouquette } from "../start/vite.mjs";

const require = createRequire(import.meta.url);

/** A module script's `src` in Start's page. */
const MODULE_SCRIPT = /<script type="module"[^>]*\ssrc="(\/[^"]+\.js)"/g;

/** Where a module script's classic build goes. */
export const classic = src => src.replace(/\.js$/, ".classic.js");

/** The built app's first page, from its server in a process of its own. */
function firstPage(out) {
  const server = pathToFileURL(join(out, "server/server.js")).href;
  const script = `const { default: server } = await import(${JSON.stringify(server)});
    const res = await server.fetch(new Request("http://localhost/", { headers: { accept: "text/html" } }));
    process.stdout.write(await res.text());`;
  return execFileSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", env: { ...process.env, NODE_ENV: "production" } });
}

const readJson = file => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {});

export const isStartApp = dir => {
  const pkg = readJson(join(dir, "package.json"));
  return Boolean(pkg.dependencies?.["@tanstack/react-start"] ?? pkg.devDependencies?.["@tanstack/react-start"]);
};

/** @param {{ dir: string, out: string }} options */
export async function buildStart({ dir, out }) {
  // The app's own Vite, with its config and chouquette's plugin.
  const vite = await import(pathToFileURL(createRequire(join(dir, "package.json")).resolve("vite")).href);
  const builder = await vite.createBuilder({ root: dir, logLevel: "warn", plugins: [chouquette()] });
  await builder.buildApp();

  const dist = join(dir, "dist");
  if (resolve(out) !== resolve(dist)) {
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    for (const part of ["server", "client"]) cpSync(join(dist, part), join(out, part), { recursive: true });
  }
  // The page's module scripts as classic ones, route chunks inlined:
  // happy-dom's module loader can't parse every library's syntax.
  for (const [, src] of firstPage(out).matchAll(MODULE_SCRIPT)) {
    await esbuild.build({
      entryPoints: [join(out, "client", src)],
      outfile: join(out, "client", classic(src)),
      bundle: true,
      format: "iife",
      platform: "browser",
      target: "es2022",
      define: { "import.meta.url": JSON.stringify(`http://localhost${src}`) },
      logLevel: "error",
    });
  }

  // The server build is ESM; the launcher, beside it, is CommonJS.
  writeFileSync(join(out, "package.json"), `${JSON.stringify({ type: "commonjs" }, null, 2)}\n`);
  writeFileSync(join(out, "server", "package.json"), `${JSON.stringify({ type: "module" }, null, 2)}\n`);

  // The launcher, with happy-dom.
  await esbuild.build({
    stdin: {
      contents: `module.exports.started = require(${JSON.stringify(require.resolve("../start/run.cjs"))}).run({ dir: __dirname });`,
      resolveDir: dirname(require.resolve("../start/run.cjs")),
      loader: "js",
    },
    outfile: join(out, "app.js"),
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node22",
    logLevel: "warning",
  });

  const pkg = readJson(join(dir, "package.json"));
  const config = readJson(join(dir, "chouquette.json"));
  writeFileSync(join(out, "app.json"), `${JSON.stringify({ name: pkg.name, ...(config.identifier && { identifier: config.identifier }), window: config.window ?? {}, runtime: "node" }, null, 2)}\n`);
  return { out };
}
