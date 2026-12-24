// esbuild options for the Obsidian plugin, shared by build.mjs and the tests.
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { builtinModules, createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sveltePlugin from "esbuild-svelte";
import { sassPlugin } from "esbuild-sass-plugin";
import { sveltePreprocess } from "svelte-preprocess";

const root = dirname(fileURLToPath(import.meta.url));
const statblocks = join(root, "src", "statblocks");
const wsDir = dirname(createRequire(import.meta.url).resolve("ws/package.json"));

// Provided by Obsidian.
const CODEMIRROR = ["autocomplete", "collab", "commands", "language", "lint", "search", "state", "view"].map((n) => `@codemirror/${n}`);
const external = [
  "obsidian",
  "electron",
  ...CODEMIRROR,
  "@lezer/common",
  "@lezer/highlight",
  "@lezer/lr",
  "bufferutil",
  "utf-8-validate",
  "node:*",
  ...builtinModules,
];

/** `import Worker from "./x.worker"` gives a constructor for a worker with that file bundled inside. */
const inlineWorker = {
  name: "inline-worker",
  setup(b) {
    b.onLoad({ filter: /\.worker\.ts$/ }, async ({ path }) => {
      const out = await build({ entryPoints: [path], bundle: true, minify: true, write: false, format: "iife", target: "es2020" });
      return {
        loader: "js",
        contents: `export default function InlineWorker() {
          const url = URL.createObjectURL(new Blob([${JSON.stringify(out.outputFiles[0].text)}], { type: "text/javascript" }));
          const worker = new Worker(url, { name: "Statblock parser" });
          URL.revokeObjectURL(url);
          return worker;
        }`,
      };
    });
  },
};

const license = readFileSync(join(statblocks, "LICENSE"), "utf8").trim();

export const pluginBuild = {
  bundle: true,
  // Svelte's browser build; the default for "node" is its server build, which never mounts anything.
  platform: "browser",
  conditions: ["svelte"],
  target: "es2020",
  external,
  // ...but the WebSocket server needs the real ws, not its "doesn't work in the browser" stub.
  alias: { "#statblocks/settings": join(statblocks, "settings", "settings.ts"), "#statblocks/editing": join(statblocks, "editing.ts"), "#statblocks": join(statblocks, "main.ts"), ws: join(wsDir, "wrapper.mjs") },
  banner: {
    js: `/*!\nOwlbear Bestiary Bridge. Source: https://github.com/Gizmo73/owlbear-obsidian-bestiary\n\nIncludes Fantasy Statblocks (https://github.com/javalent/fantasy-statblocks):\n\n${license}\n*/`,
  },
  plugins: [
    sveltePlugin({ compilerOptions: { css: "injected" }, preprocess: sveltePreprocess(), filterWarnings: () => false }),
    inlineWorker,
  ],
  logLevel: "warning",
};

/** Everything the statblock code needs in styles.css. */
export const stylesBuild = {
  entryPoints: [join(statblocks, "styles.css")],
  bundle: true,
  plugins: [sassPlugin()],
  logLevel: "warning",
};
