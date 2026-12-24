import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import { definitionData } from "../packages/mokly/src/authoring/runtime.js";
import type { BundleParams } from "../packages/mokly/src/generated/sidecar/BundleParams.js";
import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { describe } from "../packages/mokly/src/sidecar/describe.js";

import { bundleParams } from "./helpers/sidecar.js";
import { fixture } from "./helpers/sidecar_assets.js";

const theme = "node_modules/theme/dist/styles.css";
const card = "node_modules/theme/dist/card.module.css";

async function compile(
  root: string,
  entry: string,
  resolution: Partial<BundleParams["moduleResolution"]> = {},
) {
  const files = {
    "node_modules/theme/package.json": JSON.stringify({
      name: "theme",
      main: "dist/styles.css",
      exports: {
        ".": "./dist/styles.css",
        "./card": "./dist/card.module.css",
        "./button": "./dist/button.js",
        "./script": "./dist/script.js",
      },
    }),
    "node_modules/plain/package.json": JSON.stringify({
      name: "plain",
      main: "main.css",
    }),
    "node_modules/plain/main.css": ".plain { color: teal }",
    "node_modules/theme/dist/button.js":
      'import "./base"; import styles, { face } from "./card.module"; export default [styles.face, face].join();',
    "node_modules/theme/dist/script.js":
      'export default "script"; export const face = "named";',
    "node_modules/theme/dist/base.css": ".base { color: teal }",
    [theme]: ".theme { color: teal }",
    [card]: ".face { color: teal }",
    "local.css": ".local { color: teal }",
    "entry.mjs": `import { definePage } from "@mokly/mokly";
${entry}
export default definePage({ title: "Names", description: "", render: () => JSON.stringify(value) });`,
  };
  for (const [file, text] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await fs.writeFile(path.join(root, file), text);
  }
  const params = bundleParams({
    sourceRoot: root,
    entryFiles: ["entry.mjs"],
    parts: [{}],
    storiesFiles: [],
  });
  Object.assign(params.moduleResolution, resolution);
  params.moduleResolution.packageRoots.unshift(root);
  const { generation, result } = await bundle(params, build);
  generation.maps = { [card]: { face: "scoped-face" } };
  await describe(generation);
  const data = definitionData(generation.handles.get("entry.mjs#default"));
  assert.ok(typeof data?.input.render === "function");
  return {
    value: JSON.parse(String(data.input.render())),
    cssModules: result.compiled.cssModules,
    imports: Object.fromEntries(
      result.modules.map(({ path, imports }) => [path, imports]),
    ),
    paths: result.modules.map(({ path }) => path),
  };
}

test("each import that resolves to a stylesheet uses the stylesheet loader", async (context) => {
  const cases: Array<{
    entry: string;
    aliases?: Record<string, string>;
    stylesheet: string;
    value: unknown;
  }> = [
    {
      entry: 'import value from "@theme";',
      aliases: { "@theme": "theme" },
      stylesheet: theme,
      value: {},
    },
    { entry: 'import value from "theme";', stylesheet: theme, value: {} },
    {
      entry: 'import value from "plain";',
      stylesheet: "node_modules/plain/main.css",
      value: {},
    },
    {
      entry: 'import value from "./local";',
      stylesheet: "local.css",
      value: {},
    },
    {
      entry: 'import value from "./local" with { type: "text" };',
      stylesheet: "local.css",
      value: {},
    },
    {
      entry:
        'import styles, { face } from "theme/card"; const value = [styles.face, face];',
      stylesheet: card,
      value: ["scoped-face", "scoped-face"],
    },
  ];
  for (const { entry, aliases = {}, stylesheet, value } of cases) {
    const compiled = await compile(await fixture(context), entry, { aliases });
    assert.deepEqual(compiled.value, value, entry);
    assert.deepEqual(compiled.imports["entry.mjs"], [stylesheet], entry);
    assert.deepEqual(
      compiled.cssModules,
      stylesheet === card ? [card] : [],
      entry,
    );
  }
});

test("a dependency's extensionless imports of stylesheets keep their CSS Module exports", async (context) => {
  const compiled = await compile(
    await fixture(context),
    'import value from "theme/button";',
  );
  assert.equal(compiled.value, "scoped-face,scoped-face");
  assert.deepEqual(compiled.imports["node_modules/theme/dist/button.js"], [
    "node_modules/theme/dist/base.css",
    card,
  ]);
});

test("one stylesheet imported by two names is one module", async (context) => {
  const compiled = await compile(
    await fixture(context),
    'import first from "./local"; import second from "./local.css"; const value = [first, first === second];',
  );
  assert.deepEqual(compiled.value, [{}, true]);
  assert.deepEqual(compiled.paths, ["entry.mjs", "local.css"]);
});

test("a stylesheet name that selects a script gives the exports of the script", async (context) => {
  const compiled = await compile(
    await fixture(context),
    'import base, { face } from "theme.css"; const value = [base, face];',
    { aliases: { "theme.css": "theme/script" } },
  );
  assert.deepEqual(compiled.value, ["script", "named"]);
  assert.deepEqual(compiled.imports["entry.mjs"], [
    "node_modules/theme/dist/script.js",
  ]);
  assert.deepEqual(compiled.cssModules, []);
});

test("an authored import of a reserved runtime path fails", async (context) => {
  for (const entry of [
    'import value from "mokly:runtime";',
    'import value from "mokly:css-map:local.css";',
  ])
    await assert.rejects(
      compile(await fixture(context), entry),
      /Mokly's generation runtime is reserved/,
      entry,
    );
});
