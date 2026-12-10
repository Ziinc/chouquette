// Runs a TanStack Start app built by `chouquette build` on chouquette's
// embedded Node, all in this process: Start's server answers requests in
// memory (no port), and its client runs in a happy-dom window whose
// react-dom is chouquette's, so routes render natively.
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { Window } = require("happy-dom");

const origin = "http://localhost";

const STREAMS = ["ReadableStream", "WritableStream", "TransformStream", "ByteLengthQueuingStrategy", "CountQueuingStrategy", "TextEncoderStream", "TextDecoderStream"];

const types = { ".js": "application/javascript", ".mjs": "application/javascript", ".json": "application/json", ".css": "text/css" };

/** A built client file for `href`, with its type, or null. */
function clientFile(dir, href) {
  const url = new URL(href);
  if (url.origin !== origin) return null;
  const file = path.join(dir, "client", decodeURIComponent(url.pathname));
  if (!file.startsWith(path.join(dir, "client")) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return null;
  const type = types[path.extname(file)] ?? "application/octet-stream";
  // The classic builds hold every chunk: a module preload of one loads nothing.
  if (type === "application/javascript" && !file.endsWith(".classic.js")) return { body: Buffer.alloc(0), type };
  return { body: fs.readFileSync(file), type };
}

/**
 * Start's page with its module scripts swapped for their classic builds
 * (from `chouquette build`) and no module preloads: happy-dom's module
 * loader can't parse every library's syntax.
 */
function classicScripts(html) {
  return html
    .replace(/<link rel="modulepreload"[^>]*>/g, "")
    .replace(/<script type="module"([^>]*\ssrc="\/[^"]+)\.js"/g, '<script$1.classic.js"');
}

/**
 * Starts the app at `dir` (its `server/` and `client/` builds) and renders
 * `url` to `host` (levain's host, as the runtime sets it up). Resolves once
 * the first page has loaded, with the window and a way to make requests in
 * process.
 */
async function run({ dir, host = globalThis.__chouquette_host, url = "/" } = {}) {
  process.env.NODE_ENV = "production";
  const server = (await import(pathToFileURL(path.join(dir, "server/server.js")).href)).default;

  /** A request to Start's server, answered in memory. */
  const dispatch = request => server.fetch(request);

  const window = new Window({
    url: origin + url,
    console,
    settings: {
      enableJavaScriptEvaluation: true,
      suppressInsecureJavaScriptEnvironmentWarning: true,
      // CSS means nothing to GPUI: stylesheets are skipped, quietly.
      disableCSSFileLoading: true,
      handleDisabledFileLoadingAsSuccess: true,
      errorCapture: "processLevel",
      navigator: { userAgent: "chouquette" },
      fetch: {
        interceptor: {
          beforeSyncRequest({ request }) {
            const file = clientFile(dir, request.url);
            if (!file) return undefined;
            return { status: 200, statusText: "OK", ok: true, url: request.url, redirected: false,
              headers: new Map([["content-type", file.type]]), body: file.body };
          },
          async beforeAsyncRequest({ request, window }) {
            const file = clientFile(dir, request.url);
            if (file) return new window.Response(file.body, { status: 200, headers: { "content-type": file.type } });
            if (new URL(request.url).origin !== origin) return undefined;
            const body = ["GET", "HEAD"].includes(request.method) ? undefined : Buffer.from(await request.arrayBuffer());
            // What a browser sends with its own requests (Start's CSRF check reads them).
            const headers = new Headers([...request.headers]);
            if (!headers.has("sec-fetch-site")) headers.set("sec-fetch-site", "same-origin");
            if (!headers.has("origin")) headers.set("origin", origin);
            const res = await dispatch(new Request(request.url, { method: request.method, headers, body }));
            return new window.Response(Buffer.from(await res.arrayBuffer()), { status: res.status, headers: [...res.headers] });
          },
        },
      },
    },
  });
  // Web streams happy-dom lacks (Start's client reads its serialized state
  // through them): Node's own.
  for (const name of STREAMS) if (!(name in window)) window[name] = globalThis[name];
  window.__chouquette_host = host;
  // Platform.OS, from the runtime (the window has no `process`).
  window.__chouquette_platform = globalThis.__chouquette_platform;

  const page = await dispatch(new Request(origin + url, { headers: { accept: "text/html" } }));
  window.document.write(classicScripts(await page.text()));
  await window.happyDOM.waitUntilComplete();
  return { window, dispatch, close: () => window.happyDOM.close() };
}

module.exports = { run, classicScripts };
