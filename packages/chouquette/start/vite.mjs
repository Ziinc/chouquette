// chouquette(): a Vite plugin for TanStack Start apps that run natively on
// chouquette's embedded Node. The client renders through
// @chouquette/react-dom; the server bundle carries its dependencies, with
// one copy of React, so the app needs no node_modules.

const swaps = { "react-dom": "@chouquette/react-dom", "react-dom/client": "@chouquette/react-dom/client" };

/** @returns {import("vite").Plugin} */
export function chouquette() {
  return {
    name: "chouquette",
    enforce: "pre",
    config: () => ({ resolve: { dedupe: ["react", "react-dom"] }, ssr: { noExternal: true }, build: { minify: false } }),
    resolveId(id, importer, options) {
      const to = swaps[id];
      if (!to || this.environment?.name !== "client") return null;
      return this.resolve(to, importer, { ...options, skipSelf: true });
    },
  };
}
