import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { satisfies } from "semver";

import {
  config,
  entry,
  lateModules,
  transform,
} from "./fixtures/vite_late_modules.js";
import { reviewPage } from "./fixtures/vite_review.js";
import { installPackage } from "./helpers/installed_package.js";
import { write } from "./helpers/native_resolution.js";

const outer = (name: string) =>
  `module.exports = "plain ${name} " + require("./inner.cjs")`;
const inner = 'module.exports = "plain inner";';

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
  "tools/outer.cjs": `${outer("setup")} + require("side-package");`,
  "tools/inner.cjs": inner,
  "src/node_modules/shown/package.json": '{ "main": "outer.cjs" }',
  "src/node_modules/shown/outer.cjs": `${outer("page")};`,
  "src/node_modules/shown/inner.cjs": inner,
  [entry]: reviewPage('__COLOR__ + ", " + shown', 'import shown from "shown";'),
};

test("an asynchronous loader of a project edits the same modules of each side", async (context) => {
  // An earlier release cannot give a nested module to the loader.
  const edits = satisfies(process.version, "^24.11.1 || >=25.1.0");
  const nested = edits ? "edited" : "plain";
  for (const side of ["head", "base"] as const) {
    const { bundle, dependencies, render, root, shutdown } = await lateModules(
      context,
      sources,
      side,
    );
    await installPackage(context, dependencies, "side-package", {
      "index.js": 'module.exports = " of the installation";',
    });
    if (side === "base")
      await write(
        path.join(path.dirname(root), "node_modules/side-package/index.js"),
        'module.exports = " above the base";',
      );
    assert.equal(
      (await render(await bundle())).html?.match(/<body>(.*)<\/body>/)?.[1],
      `edited setup ${nested} inner of the installation, edited page ${nested} inner`,
      side,
    );
    await shutdown();
  }
});
