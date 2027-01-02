import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { CssResult } from "../packages/mokly/src/generated/sidecar/CssResult.js";

import { link, nativeRoot, write } from "./helpers/native_resolution.js";
import { bundleParams, cssParams, startSidecar } from "./helpers/sidecar.js";

/** Process `a{}` on a side with a plugin that gives the values of the installed package `reader`. */
async function values(
  context: TestContext,
  side: "head" | "base",
  reader: string,
  sources: (side: string) => Record<string, string>,
) {
  const root = await nativeRoot(context);
  const head = path.join(root, "head");
  const installed = path.join(head, "node_modules");
  for (const name of ["head", "base"])
    for (const [file, source] of Object.entries({
      "postcss.mjs": `import reader from "reader";
        export default { plugins: [{ postcssPlugin: "values", async Once(root) {
          root.append({ prop: "values", value: (await reader((name) => import(name, {}))).join("_") });
        } }] };`,
      ...sources(name),
    }))
      await write(path.join(root, name, file), source);
  await write(path.join(installed, "reader/package.json"), "{}");
  await write(
    path.join(installed, "reader/index.js"),
    `const fs = require("node:fs");
    const path = require("node:path");
    const { pathToFileURL } = require("node:url");
    const root = path.resolve(__dirname, "../..");
    const code = (error) => error.code;
    module.exports = async (load) => { ${reader} };`,
  );
  await write(
    path.join(installed, "second/index.js"),
    'module.exports = require("lab-local").label;',
  );
  await link(path.join(head, "packages/local"), `${installed}/lab-local`);
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const { text } = await sidecar.call<CssResult>(
    "processCss",
    cssParams({
      context: side,
      sourceRoot: path.join(root, side),
      repositoryRoots: [head],
      postcss: "postcss.mjs",
      moduleResolution: {
        ...bundleParams().moduleResolution,
        dependencyRoot: head,
        packageRoots: [head],
      },
      text: "a{}",
    }),
  );
  await sidecar.call("shutdown");
  return /values:\s*([\w.-]+)/.exec(text)?.[1]?.split("_");
}

const local = (side: string) => ({
  "packages/local/package.json":
    '{ "name": "lab-local", "exports": { "import": "./index.mjs", "require": "./index.cjs" } }',
  "packages/local/index.mjs": `export const label = "${side}";`,
  "packages/local/index.cjs": `exports.label = "${side}";`,
});

for (const side of ["head", "base"] as const)
  test(`an installed package loads the repository files of the PostCSS ${side}`, async (context) => {
    const found = await values(
      context,
      side,
      `return [
        require("lab-local").label,
        (await import("lab-local")).label,
        require("second"),
        require("../../tokens.cjs"),
        require(require.resolve("lab-local")).label,
        (await load(pathToFileURL(process.cwd() + "/own.mjs").href)).label,
        (await load(pathToFileURL(process.cwd() + "/own.cjs").href)).label,
      ];`,
      (name) => ({
        ...local(name),
        "tokens.cjs": `module.exports = "${name}";`,
        "own.mjs": 'export { label } from "lab-local";',
        "own.cjs": 'exports.label = require("lab-local").label;',
      }),
    );
    assert.deepEqual(found, Array(7).fill(side));
  });

test("an installed package gets the error code of Node for a file that the PostCSS base lacks", async (context) => {
  const found = await values(
    context,
    "base",
    `const attempt = (run) => { try { return run(); } catch (error) { return code(error); } };
    return [
      attempt(() => require("../../added.cjs")),
      await import("../../added.cjs").then(({ default: label }) => label, code),
    ].map((text) => text.replaceAll("_", "-"));`,
    (name) => ({
      ...local(name),
      ...(name === "head" && { "added.cjs": 'module.exports = "head";' }),
    }),
  );
  assert.deepEqual(found, ["MODULE-NOT-FOUND", "ERR-MODULE-NOT-FOUND"]);
});

test("a PostCSS base loads a module that an installed package writes in the working tree", async (context) => {
  const found = await values(
    context,
    "base",
    `const labels = [];
    for (const [name, write] of Object.entries({
      file: (file, text) => fs.writeFileSync(file, text),
      descriptor(file, text) {
        const opened = fs.openSync(file, "w");
        fs.writeSync(opened, text);
        fs.closeSync(opened);
      },
    })) {
      const file = path.join(root, "made-" + name + ".cjs");
      write(file, 'module.exports = "' + name + '";');
      labels.push(require(file));
      fs.rmSync(file);
    }
    return labels;`,
    local,
  );
  assert.deepEqual(found, ["file", "descriptor"]);
});
