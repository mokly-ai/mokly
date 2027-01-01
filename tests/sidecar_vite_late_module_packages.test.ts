import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  config,
  entry,
  lateModules,
  transform,
  unexpected,
} from "./fixtures/vite_late_modules.js";
import { reviewPage } from "./fixtures/vite_review.js";
import { link } from "./helpers/native_resolution.js";

const workspace = {
  "vite.config.mjs": config(transform('load("./tools/load.cjs")()')),
  "tools/load.cjs": 'module.exports = () => require("local").color;',
  "packages/local/package.json": '{ "name": "local", "main": "index.js" }',
  "packages/local/index.js": 'exports.color = "navy";',
};

for (const side of ["head", "base"] as const)
  test(`a late package name of a module plugin of the ${side} makes the workspace package an input`, async (context) => {
    const { bundle, dependencies, digest, render, root, shutdown } =
      await lateModules(context, workspace, side);
    if (side === "base")
      await fs.cp(
        path.join(root, "packages"),
        path.join(dependencies, "packages"),
        { recursive: true },
      );
    await link(
      path.join(dependencies, "packages/local"),
      path.join(dependencies, "tools/node_modules/local"),
    );
    const built = await bundle();
    assert.match((await render(built)).html!, /navy/u);
    for (const input of ["package.json", "index.js"].map(
      (file) => `packages/local/${file}`,
    ))
      assert.equal(built.compiled.metadataInputs[input], await digest(input));
    await shutdown();
  });

test("a workspace package that the Vite config writes first is no input of a build", async (context) => {
  const { bundle, render, root, shutdown } = await lateModules(context, {
    ...workspace,
    "vite.config.mjs": config(
      transform('load("./tools/load.cjs")()'),
      Object.entries(workspace)
        .filter(([file]) => file.startsWith("packages/"))
        .map(
          ([file, text]) =>
            `fs.writeFileSync(import.meta.dirname + "/${file}", ${JSON.stringify(text)});`,
        )
        .join("\n"),
    ),
  });
  await link(
    path.join(root, "packages/local"),
    path.join(root, "tools/node_modules/local"),
  );
  const built = await bundle();
  assert.match((await render(built)).html!, /navy/u);
  for (const file of ["package.json", "index.js"])
    assert.ok(!(`packages/local/${file}` in built.compiled.metadataInputs));
  await shutdown();
});

test("an edit of a module that a page loaded before a plugin uses it needs a fresh worker", async (context) => {
  const page = (text: string) =>
    reviewPage(text, 'import { color } from "installed";');
  const { bundle, render, root, write, shutdown } = await lateModules(context, {
    ...workspace,
    [entry]: page("color"),
    "src/node_modules/installed/package.json":
      '{ "name": "installed", "main": "index.js" }',
    "src/node_modules/installed/index.js":
      'exports.color = require("local").color;',
  });
  for (const folder of ["src", "tools"])
    await link(
      path.join(root, "packages/local"),
      path.join(root, folder, "node_modules/local"),
    );
  assert.match((await render(await bundle(unexpected))).html!, /navy/u);
  await write("packages/local/index.js", 'exports.color = "maroon";');
  await write(entry, page("__COLOR__"));
  await assert.rejects(bundle(unexpected), { code: "fresh-worker-required" });
  await shutdown();
});
