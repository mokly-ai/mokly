import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import {
  at,
  chosen,
  config,
  late,
  lateModules,
  navy,
  transform,
} from "./fixtures/vite_late_modules.js";
import type { Choice } from "./fixtures/vite_late_modules.js";

const manifest = "tools/package.json";
const main = JSON.stringify({ main: "late.cjs" });

interface Input extends Choice {
  inputs: string[];
}

const choices: Record<string, Input> = {
  "the main field of a folder": {
    load: 'load("./tools").color',
    files: { [manifest]: main },
    inputs: [manifest],
  },
  "a manifest without a main field": {
    load: 'load("./tools").color',
    files: { [manifest]: "{}", "tools/index.js": 'exports.color = "navy";' },
    inputs: [manifest],
  },
  "a subpath import of its importer": {
    load: 'load("./tools/load.cjs")()',
    files: {
      [manifest]: JSON.stringify({ imports: { "#late": "./late.cjs" } }),
      "tools/load.cjs": 'module.exports = () => require("#late").color;',
    },
    inputs: [manifest],
  },
  "a link of its folder": {
    load: 'load("./current/late.cjs").color',
    links: { current: "tools" },
    inputs: ["current/late.cjs"],
  },
  "the main field of a folder with an end slash": {
    load: 'load("./tools/").color',
    files: {
      [manifest]: JSON.stringify({ main: "../tools.json" }),
      "tools.json": '{ "color": "navy" }',
    },
    inputs: [manifest],
  },
  "the main field of a folder that an installed module names": {
    load: `load("./tools/node_modules/reader")(${at("tools")}).color`,
    files: {
      [manifest]: main,
      "tools/node_modules/reader/index.js":
        "module.exports = (file) => require(file);",
    },
    inputs: [manifest],
  },
  "a link that a resolve hook of the project looks up": {
    load: `(load("node:module").registerHooks({
      resolve: (name, context, next) => name === "late"
        ? { url: import.meta.resolve("./current/late.cjs"), shortCircuit: true }
        : next(name, context),
    }), load("late")).color`,
    links: { current: "tools" },
    inputs: ["current/late.cjs"],
  },
  "a link that Node keeps in the address": {
    load: 'load("./current/late.cjs").color',
    links: { current: "tools" },
    env: { NODE_OPTIONS: "--preserve-symlinks" },
    inputs: ["current/late.cjs"],
  },
  "a link that a subpath import names with a query": {
    load: '(await (await import(import.meta.resolve("./tools/load.mjs"))).load()).color',
    files: {
      [manifest]: JSON.stringify({
        imports: { "#late": "./link%20of/late.mjs?variant=one" },
      }),
      "tools/load.mjs": 'export const load = () => import("#late");',
      "other/late.mjs": 'export const color = "navy";',
    },
    links: { "tools/link of": "other" },
    inputs: [manifest, "tools/link of/late.mjs"],
  },
  "a chain of links": {
    load: 'load("./current").color',
    files: { [manifest]: main },
    links: { middle: "tools", current: "middle" },
    inputs: ["current", "middle"].flatMap((folder) => [
      `${folder}/package.json`,
      `${folder}/late.cjs`,
    ]),
  },
};

for (const [name, choice] of Object.entries(choices))
  test(`${name} that selects a late file is an input of the bundle`, async (context) => {
    const { bundle, digest, render, shutdown } = await chosen(context, choice);
    const built = await bundle();
    assert.match((await render(built)).html!, /navy/u);
    for (const input of choice.inputs)
      assert.equal(built.compiled.metadataInputs[input], await digest(input));
    await shutdown();
  });

for (const [name, load, text, absent] of [
  ["main field", 'load("./tools")', { main: "gone.cjs" }, "tools/gone.cjs"],
  [
    "subpath import",
    'load("./tools/inner/load.cjs")()',
    { imports: {} },
    "tools/inner/package.json",
  ],
] as const)
  test(`a manifest whose ${name} gives no file to a handled late require is an input of the bundle`, async (context) => {
    const { bundle, digest, render, shutdown } = await chosen(context, {
      load: `(() => { try { return ${load}.color; } catch { return "navy"; } })()`,
      files: {
        [manifest]: JSON.stringify(text),
        "tools/inner/load.cjs": 'module.exports = () => require("#late");',
      },
    });
    const built = await bundle();
    assert.match((await render(built)).html!, /navy/u);
    const { metadataInputs } = built.compiled;
    assert.equal(metadataInputs[manifest], await digest(manifest));
    assert.equal(metadataInputs[absent], null);
    await shutdown();
  });

test("a plugin can handle a late subpath import whose file name is too long to read", async (context) => {
  const { bundle, render, shutdown } = await chosen(context, {
    load: '(() => { try { return load("./tools/load.cjs")().color; } catch { return "navy"; } })()',
    files: {
      "tools/load.cjs": 'module.exports = () => require("#late");',
      [manifest]: JSON.stringify({
        imports: { "#late": `./${"long".repeat(99)}.cjs` },
      }),
    },
  });
  assert.match((await render(await bundle())).html!, /navy/u);
  await shutdown();
});

test("the base of a comparison has the manifest of a late folder that a plugin names by its path in the working tree", async (context) => {
  const files = { [manifest]: main, [late]: navy };
  const { bundle, dependencies, digest, render, root, shutdown, write } =
    await lateModules(context, files, "base");
  const tools = path.join(dependencies, "tools");
  await fs.cp(path.join(root, "tools"), tools, { recursive: true });
  await write(
    "vite.config.mjs",
    config(transform(`load(${JSON.stringify(tools)}).color`)),
  );
  const built = await bundle();
  assert.match((await render(built)).html!, /navy/u);
  assert.equal(built.compiled.metadataInputs[manifest], await digest(manifest));
  await shutdown();
});

test("a manifest that selects a late file for the lightningcss transformer is an input of the stylesheet", async (context) => {
  const { digest, params, root, shutdown, sidecar } = await lateModules(
    context,
    {
      "vite.config.mjs": `import { createRequire } from "node:module";
        const load = createRequire(import.meta.url);
        const color = () => load("./tools").color && { type: "rgb", r: 0, g: 0, b: 128, alpha: 1 };
        export default { css: { transformer: "lightningcss", lightningcss: { visitor: { Color: color } } } };`,
      [manifest]: main,
      [late]: navy,
      "src/site.css": ".site { color: teal }",
    },
  );
  const { text, metadataInputs } = await sidecar.call<ViteCssResult>(
    "transformViteCss",
    {
      setup: { ...params, entryFiles: [] },
      stylesheet: "src/site.css",
      file: path.join(root, "src/site.css"),
    },
  );
  assert.match(text, /#000080|navy/u);
  assert.equal(metadataInputs[manifest], await digest(manifest));
  await shutdown();
});
