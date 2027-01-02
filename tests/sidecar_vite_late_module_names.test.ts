import assert from "node:assert/strict";
import test from "node:test";

import {
  config,
  lateModules,
  transform,
} from "./fixtures/vite_late_modules.js";
import { link } from "./helpers/native_resolution.js";

const late = "tools/late.cjs";
const other = "tools/other.cjs";
const address = (file: string) => `new URL("./${file}", import.meta.url).href`;

const path = (file: string) => `import.meta.dirname + "/${file}"`;

/** A config whose hook runs `answer` for a name without a file, such as the one of `load`. */
const alias = (answer: string, load = 'load("virtual-color").color') =>
  config(
    transform(load),
    `const { registerHooks } = await import("node:module");
    registerHooks({ resolve(specifier, context, next) {
      if (!specifier.startsWith("virtual-")) return next(specifier, context);
      ${answer}
    } });`,
  );

/** A helper that registers a hook, imports a name through it, and removes it in one step. */
const once = `const { registerHooks } = require("node:module");
  const { pathToFileURL } = require("node:url");
  const url = pathToFileURL(__dirname + "/late.cjs").href;
  module.exports = async (name) => {
    const hooks = registerHooks({ resolve: (specifier, context, next) => specifier === name
      ? { url, format: "commonjs", shortCircuit: true }
      : next(specifier, context) });
    try { return await import(name); } finally { hooks.deregister(); }
  };`;

const generated = `"import late from " + JSON.stringify(${address(late)}) + "; export const { color } = late;"`;

for (const [name, source] of [
  [
    "a hook selects between two lookups of another file",
    alias(`load.resolve("./${other}");
      const result = next(${path(late)}, context);
      load.resolve("./${other}");
      return result;`),
  ],
  [
    "a hook selects without the next hook",
    alias(
      `return { url: ${address(late)}, format: "commonjs", shortCircuit: true };`,
    ),
  ],
  [
    "a hook that lives only for one import selects",
    config(
      transform('(await go("virtual-color")).default.color'),
      `const go = load("./tools/go.cjs");`,
    ),
  ],
  [
    "a module loads after it asked for the address of another file",
    alias(
      `const file = specifier === "virtual-color" ? ${address(late)} : ${address(other)};
      return { url: file, format: "commonjs", shortCircuit: true };`,
      `(await import("data:text/javascript," + encodeURIComponent('import.meta.resolve("virtual-other"); export { default } from "virtual-color";'))).default.color`,
    ),
  ],
  [
    "a generated module imports",
    config(
      transform(
        `(await import("data:text/javascript," + encodeURIComponent(${generated}))).color`,
      ),
    ),
  ],
  [
    "code without an address imports",
    config(
      transform(
        `(await vm.runInThisContext("import(" + JSON.stringify(${address(late)}) + ")", {
          importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
        })).default.color`,
      ),
      'const { default: vm } = await import("node:vm");',
    ),
  ],
] as const)
  test(`a late file that ${name} is an input of the bundle`, async (context) => {
    const { bundle, digest, render, shutdown } = await lateModules(context, {
      "vite.config.mjs": source,
      "tools/go.cjs": once,
      [late]: 'exports.color = "navy";',
      [other]: 'exports.color = "maroon";',
    });
    const built = await bundle();
    assert.match((await render(built)).html!, /navy/u);
    const { metadataInputs } = built.compiled;
    assert.equal(metadataInputs[late], await digest(late));
    assert.ok(!(other in metadataInputs));
    await shutdown();
  });

test("a hook that also looks up the module of a package by its path keeps the manifest an input", async (context) => {
  const files = {
    "packages/local/package.json": '{ "name": "local", "main": "index.js" }',
    "packages/local/index.js": 'exports.color = "navy";',
  };
  const { bundle, digest, render, root, shutdown } = await lateModules(
    context,
    {
      "vite.config.mjs":
        alias(`const result = next("local", { ...context, parentURL: ${address("tools/hook.cjs")} });
        next(${path("packages/local/index.js")}, context);
        return result;`),
      ...files,
    },
  );
  await link(`${root}/packages/local`, `${root}/tools/node_modules/local`);
  const built = await bundle();
  assert.match((await render(built)).html!, /navy/u);
  for (const file of Object.keys(files))
    assert.equal(built.compiled.metadataInputs[file], await digest(file));
  await shutdown();
});
