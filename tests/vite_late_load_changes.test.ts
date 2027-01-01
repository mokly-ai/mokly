import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";

import {
  component,
  htmlScreen,
  stylesheetConfig,
} from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";
import { build, git, write } from "./helpers/static_changes.js";

const review = { review: { base: "fixture-base" } };

/** A plugin that requires a repository module while it handles a stylesheet. */
const postcss = (before = "") => `module.exports = { plugins: [{
  postcssPlugin: "late", Once(root) {
    ${before}
    const { color } = require("./tools/color.cjs");
    root.walkDecls("color", (declaration) => { declaration.value = color; });
  } }] };`;

async function site(context: TestContext, files: Record<string, string>) {
  const root = await consumer(context, {
    ".gitignore": "node_modules\n.context/\n",
    "tools/color.cjs": 'exports.color = "teal";',
    ...files,
  });
  for (const args of [
    ["init", "-q"],
    ["config", "user.name", "Mokly Test"],
    ["config", "user.email", "test@example.com"],
    ["add", "."],
    ["commit", "-qm", "base"],
    ["branch", "fixture-base"],
  ])
    await git(root, ...args);
  return root;
}

test("Changes shows an edit of a module that a PostCSS plugin requires for a stylesheet", async (context) => {
  const root = await site(context, {
    "mokly.config.json": stylesheetConfig([], review),
    "postcss.config.cjs": postcss(),
    "src/card.css": ".card { color: red }",
    "src/card.mockup.tsx": component(
      'import css from "./card.css?inline";',
      "<p>{css}</p>",
    ),
  });
  await write(root, "tools/color.cjs", 'exports.color = "maroon";');
  const built = await build(root, ["--sidecars=1"]);
  assert.equal(built.index.changesStatus, "ready", built.stderr);
  assert.deepEqual(
    built.index.components.map(({ path, changes }) => ({ path, ...changes })),
    [{ path: "card", status: "ready", included: true, kind: "changed" }],
  );
});

/** A plugin that requires `file` while it handles the module of the card. */
const modulePlugin = (file: string) => ({
  "mokly.config.json": stylesheetConfig([], review),
  "vite.config.mjs": `import { createRequire } from "node:module";
    const load = createRequire(import.meta.url);
    export default { plugins: [{ name: "late", transform(code, id) {
      if (id.endsWith("/color.ts"))
        return code.replace("__COLOR__", load("./${file}").color);
    } }] };`,
  "src/color.ts": 'export const color = "__COLOR__";',
  "src/card.mockup.tsx": component(
    'import { color } from "./color";',
    "<p>{color}</p>",
  ),
});

async function changedCard(root: string) {
  const { index, stderr } = await build(root, ["--sidecars=1"]);
  assert.equal(index.changesStatus, "ready", stderr);
  const card = index.components.find(({ path }) => path === "card");
  assert.deepEqual(card?.changes, {
    status: "ready",
    included: true,
    kind: "changed",
  });
}

test("Changes shows an edit of a module that a plugin requires for a JavaScript module", async (context) => {
  const root = await site(context, modulePlugin("tools/color.cjs"));
  await write(root, "tools/color.cjs", 'exports.color = "maroon";');
  await changedCard(root);
});

test("Changes shows an edit of a manifest that a plugin requires when another page imports a module beside it", async (context) => {
  const manifest = "tools/package.json";
  const root = await site(context, {
    ...modulePlugin(manifest),
    [manifest]: '{ "color": "teal" }',
    "tools/value.ts": 'export const value = "other";',
    "src/other.mockup.tsx": component(
      'import { value } from "../tools/value";',
      "<p>{value}</p>",
    ).replace("path:'card'", "path:'other'"),
  });
  await write(root, manifest, '{ "color": "maroon" }');
  await changedCard(root);
});

test("a build ends when one stylesheet writes the module that another one required", async (context) => {
  const root = await site(context, {
    "mokly.config.json": stylesheetConfig(
      ["styles/read.css", "styles/write.css"],
      review,
    ),
    "postcss.config.cjs": postcss(`if (root.source.input.file.includes("write"))
      require("node:fs").writeFileSync(__dirname + "/tools/color.cjs",
        'exports.color = "teal"; // ' + process.hrtime.bigint());`),
    "styles/read.css": ".site { color: red }",
    "styles/write.css": ".other { color: red }",
    "src/home.screen.html": htmlScreen,
  });
  await write(root, "src/home.screen.html", htmlScreen.replace("Home<", "A<"));
  const built = await build(root, ["--sidecars=1"]);
  assert.equal(built.index.changesStatus, "ready", built.stderr);
  assert.equal(built.index.screens.length, 1);
});
