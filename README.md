# chouquette

Native apps in React, drawn by [GPUI](https://www.gpui.rs) on Linux, macOS, Windows, iOS and Android, with no Rust in the app. Part of [Boulangerie](https://boulangerie.tznc.dev): chouquette is its TypeScript library, on the shared host [levain](https://github.com/Ziinc/levain).

```tsx
import { render } from "chouquette";
import { useState } from "react";

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <div className="size-full flex-col items-center justify-center gap-4">
      <p className="text-2xl font-bold">Count: {count}</p>
      <button className="px-4 py-2 rounded-md bg-primary" onClick={() => setCount(c => c + 1)}>
        Increment
      </button>
    </div>
  );
}

render(<Counter />, { theme: { primary: "#2563eb" } });
```

## Quick start

```sh
npm create chouquette my-app
cd my-app
npm install
npm run dev     # the app, reloading as you edit
npm test        # its headless tests
```

`chouquette build` bundles the app (and compiles it to QuickJS bytecode with `--release`); `chouquette build --target android-arm64|android-x86_64|ios|ios-sim` builds it for a phone; `chouquette bundle` makes installers with Tauri. Signing is yours, through Tauri.

## Writing an app

- **Elements:** `div`, `span`, `p`, `h1`–`h6`, `button`, `a`, `input`, `form`, `ul`/`ol`/`li`, the sectioning tags (`main`, `nav`, `section`…, drawn as boxes with their roles), `canvas` with `rect`/`circle`/`path`, plus `<text>`, `<icon name>` and native components typed from the host's manifests: gpui-kit's (`<kit-tag>`, `<kit-progress>`…) and, with `"components": ["gpui-kit", "gpui-bootstrap"]` in `chouquette.json`, gpui-bootstrap's (`<bs-button>`, `<bs-card>`…). Text and inline elements (`<a>`, `<strong>`, `<code>`…) flow as one paragraph.
- **Styling:** Tailwind classes in `className`, with theme tokens (`bg-primary`) from `render`'s `theme`, one colour or one per appearance. A `style` object works for the properties that have a class.
- **Events:** `onClick`, `onChange`, forms with `action={formData => …}`, `onWindowKeyDown`, `onDragBy`, `onPickFile`. Links open as in a browser: a URL in the system's app, an app path in Next's router.
- **Hooks:** `useKeymap("ctrl-k", fn)`, `useAppearance()`, `useWindowEvent("focus", fn)`, `useAppState()`.
- **Long lists:** `<List rows={10_000} renderRow={i => …} />` renders only what is on screen.
- **Platform:** `Platform.OS` and `Platform.select({ ios, android, phone, desktop, default })`, as in React Native; `clipboard`, `windows` (open, close, title, bounds), `menu` (`set`, `popup`; desktop), `app` (appearance, open URL, paths, info, deep links, restart, exit), `dialog`, `notification`, `tray`, `shortcut`, `updates`, `haptics`, `location` and `cli`, all async. `createRoot({ window })` renders into another window.
- **Storage:** `localStorage`, kept in the app's data folder (`identifier` in `chouquette.json` names it on desktop).

## Testing

- `chouquette/test`: `render`, `screen.getByRole`, `user.click/fill/keydown`, `toBeVisible`, in Vitest, without a host.
- End to end: `@playwright/test` drives the real app through gpui-playwright (`chouquette/playwright`).
- Property tests with fast-check, and visual tests with gpui-visual-test.

## Runtimes

- **QuickJS** (the default) is embedded in the host: small and fast to start, with web APIs (`fetch`, `URL`, `TextEncoder`, `crypto`, timers) but not Node's.
- **Node** (`"runtime": "node"` in `chouquette.json`) is libnode, embedded: every Node API. Phones use [nodejs-mobile](https://github.com/fogtape/nodejs-mobile)'s Node 26.

## Next.js

Wrap `next.config` in `withChouquette` from `chouquette/next`, then `chouquette build`. The app runs on embedded Node with no HTTP port: the App Router, server components, route handlers and server actions run in process, and `react-dom` becomes `@chouquette/react-dom`. Styling is Tailwind only: CSS files, CSS modules and DOM-heavy libraries don't draw.

## TanStack Start

A Start app (one depending on `@tanstack/react-start`) builds with `chouquette build` as it is: chouquette adds its Vite plugin (`chouquette/start/vite`), which renders the client through `@chouquette/react-dom` and bundles the server with its dependencies. The app runs on embedded Node with no HTTP port: routes, loaders and server functions run in process. Styling is Tailwind only, as with Next.js.

## Status

Pre-release. Not yet: images, touch gestures and safe areas on phones. MIT licensed.
