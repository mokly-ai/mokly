import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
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
import { link, write } from "./helpers/native_resolution.js";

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
  "tools/outer.cjs": `const { _resolveFilename } = require("node:module");
    const parent = { filename: __filename, paths: [process.env.CHOSEN] };
    ${outer("setup")} + require("side-package") + require("side-workspace/leaf") +
      require(_resolveFilename("side-package", parent));`,
  "tools/inner.cjs": inner,
  "workspace/package.json": "{}",
  "workspace/leaf.js": 'module.exports = " workspace";',
  "src/node_modules/shown/package.json": '{ "main": "outer.cjs" }',
  "src/node_modules/shown/outer.cjs": `${outer("page")} + require("side-package");`,
  "src/node_modules/shown/inner.cjs": inner,
  [entry]: reviewPage('__COLOR__ + ", " + shown', 'import shown from "shown";'),
};

/** A package that names its place. */
const sidePackage = (place: string) => ({
  "package.json": "{}",
  "index.js": `module.exports = " ${place}";`,
});

test("an asynchronous loader of a project edits the same modules of each side", async (context) => {
  // An earlier release cannot give a nested module to the loader.
  const edits = satisfies(process.version, "^24.11.1 || >=25.1.0");
  const nested = edits ? "edited" : "plain";
  const chosen = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-chosen-"));
  context.after(() => fs.rm(chosen, { recursive: true, force: true }));
  const install = async (modules: string, name: string, files: object) => {
    for (const [file, text] of Object.entries(files))
      await write(path.join(modules, name, file), text as string);
  };
  await install(chosen, "side-package", sidePackage("chosen"));
  for (const side of ["head", "base"] as const) {
    const { bundle, dependencies, render, root, shutdown } = await lateModules(
      context,
      sources,
      side,
      { ...process.env, CHOSEN: chosen },
    );
    await installPackage(
      context,
      dependencies,
      "side-package",
      sidePackage("installed"),
    );
    const workspace = path.join(dependencies, "node_modules/side-workspace");
    context.after(() => fs.rm(workspace, { force: true }));
    await fs.rm(workspace, { force: true });
    await install(dependencies, "workspace", {
      "package.json": "{}",
      "leaf.js": 'module.exports = " workspace";',
    });
    await link(path.join(dependencies, "workspace"), workspace);
    // The installation decides, and not a folder above the base.
    if (side === "base") {
      const above = path.join(path.dirname(root), "node_modules");
      await install(above, "side-package", sidePackage("above"));
      await install(above, "side-workspace", {
        "package.json": '{ "exports": "./index.js" }',
      });
    }
    assert.equal(
      (await render(await bundle())).html?.match(/<body>(.*)<\/body>/)?.[1],
      `edited setup ${nested} inner installed workspace chosen, edited page ${nested} inner installed`,
      side,
    );
    await shutdown();
  }
});
