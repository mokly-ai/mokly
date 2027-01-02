import assert from "node:assert/strict";
import test from "node:test";

import { answers, both, start, tries } from "./helpers/base_process.js";

for (const [name, call] of [
  [
    "a null parent",
    'register(new URL("./loader.mjs", import.meta.url), null);',
  ],
  ["no parent", 'register(new URL("./loader.mjs", import.meta.url));'],
  [
    "its address in the options",
    'register("./loader.mjs", { parentURL: import.meta.url });',
  ],
] as const)
  test(`a module of NODE_OPTIONS registers a loader of the base with ${name}`, async (context) => {
    const main = await start(
      context,
      "import",
      () => "./own.mjs",
      both({
        "own.mjs": `import { register } from "node:module"; ${call}`,
        "loader.mjs": `import "installed";
          ${answers("asked")}`,
      }),
    );
    assert.equal(
      await main(`console.log(${tries('import("asked")')});`),
      "found",
    );
  });

test("only a loader that a module of NODE_OPTIONS registers gets the installed packages", async (context) => {
  const loader = `let found = "none"; try { await import("installed"); found = "found"; } catch {}
    export const resolve = (name, context, next) => name.startsWith("asked-by:")
      ? { url: "data:text/javascript,export default '" + found + "'", shortCircuit: true } : next(name, context);`;
  const main = await start(
    context,
    "import",
    () => "./own.mjs",
    both({ "own.mjs": 'import "installed";', "app/loader.mjs": loader }),
  );
  assert.equal(
    await main(`import { register } from "node:module";
      register("./app/loader.mjs", import.meta.url);
      console.log((await import("asked-by:main")).default);`),
    "none",
  );
});

for (const [name, register] of [
  [
    "a CommonJS module",
    'register("./loader.mjs", require("node:url").pathToFileURL(__filename));',
  ],
  [
    "an installed package",
    'require("registers")(require("node:url").pathToFileURL(__dirname + "/loader.mjs"));',
  ],
  [
    "a name in the folder of the process",
    'register("loads", require("node:url").pathToFileURL("./"));',
  ],
] as const)
  test(`a module of NODE_OPTIONS registers a loader through ${name}`, async (context) => {
    const main = await start(context, "require", () => "./own.cjs", {
      ...both({
        "own.cjs": `const { register } = require("node:module"); ${register}`,
        "loader.mjs": `import { register } from "node:module"; import "installed";
          register("./second.mjs", import.meta.url);
          ${answers("first")}`,
        "second.mjs": `import "installed";
          ${answers("second")}`,
      }),
      "work/node_modules/registers/index.js":
        'module.exports = (file) => require("node:module").register(file);',
      "work/node_modules/loads/package.json": '{ "exports": "./index.mjs" }',
      "work/node_modules/loads/index.mjs": answers("first", "second"),
    });
    assert.equal(
      await main(
        `console.log(${tries('import("first")')}, ${tries('import("second")')});`,
      ),
      "found found",
    );
  });

for (const kind of ["import", "require"] as const)
  test(`a package of NODE_OPTIONS registers its loader from the folder of a base with --${kind}`, async (context) => {
    const code = 'register("tool/loader", pathToFileURL("./"));';
    const main = await start(context, kind, () => "tool", {
      "base/own.mjs": "",
      "work/node_modules/tool/package.json":
        '{ "exports": { ".": { "import": "./i.mjs", "require": "./r.cjs" }, "./loader": "./loader.mjs" } }',
      "work/node_modules/tool/i.mjs": `import { register } from "node:module";
        import { pathToFileURL } from "node:url"; ${code}`,
      "work/node_modules/tool/r.cjs": 'require("./part.cjs");',
      "work/node_modules/tool/part.cjs": `const { register } = require("node:module");
        const { pathToFileURL } = require("node:url"); ${code}`,
      "work/node_modules/tool/loader.mjs": answers("asked"),
    });
    assert.equal(
      await main(`console.log(${tries('import("asked")')});`),
      "found",
    );
  });
