import assert from "node:assert/strict";
import test from "node:test";

import {
  config,
  lateModules,
  transform,
} from "./fixtures/vite_late_modules.js";

/** A config whose asynchronous loader edits each CommonJS module, also one that another one requires. */
const sources = {
  "vite.config.mjs": `import { register } from "node:module";
    register("./tools/loader.mjs", import.meta.url);
    ${config(
      transform(
        '(await import(new URL("./tools/outer.cjs", import.meta.url).href)).default',
      ),
    )}`,
  "tools/loader.mjs": `import fs from "node:fs";
    export const load = async (url, context, next) => {
      const loaded = await next(url, context);
      if (!url.endsWith("er.cjs")) return loaded;
      const source = String(loaded.source ?? fs.readFileSync(new URL(url), "utf8"));
      return { ...loaded, source: source.replaceAll("plain", "edited") };
    };`,
  "tools/outer.cjs":
    'module.exports = "plain outer " + require("./inner.cjs");',
  "tools/inner.cjs": 'module.exports = "plain inner";',
};

test("an asynchronous loader of a project edits the same modules of each side", async (context) => {
  const pages = [];
  for (const side of ["head", "base"] as const) {
    const { bundle, render, shutdown } = await lateModules(
      context,
      sources,
      side,
    );
    pages.push((await render(await bundle())).html);
    await shutdown();
  }
  assert.match(pages[0]!, /edited outer (plain|edited) inner/);
  assert.equal(pages[1], pages[0]);
});
