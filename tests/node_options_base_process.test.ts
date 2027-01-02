import assert from "node:assert/strict";
import test from "node:test";

import { both, start, tries } from "./helpers/base_process.js";

test("only the modules of NODE_OPTIONS get the installed packages on a base", async (context) => {
  const main = await start(
    context,
    "import",
    () => "./own.mjs",
    both({
      "own.mjs": 'import "./tools/part.mjs"; import "installed";',
      "tools/part.mjs":
        'import "installed"; globalThis.late = () => import("installed");',
    }),
  );
  const child = `console.log(${tries('import("installed")')});`;
  assert.equal(
    await main(`import { Worker } from "node:worker_threads";
      import { execFileSync } from "node:child_process";
      import fs from "node:fs"; import { once } from "node:events";
      console.log(${tries("globalThis.late()")}, ${tries('import("installed")')});
      fs.mkdirSync("below"); fs.writeFileSync("below/child.mjs", ${JSON.stringify(child)});
      console.log(String(execFileSync(process.execPath, ["below/child.mjs"])).trim());
      await once(new Worker(new URL("./below/child.mjs", import.meta.url)), "exit");`),
    [
      "found ERR_MODULE_NOT_FOUND",
      ...Array(2).fill("ERR_MODULE_NOT_FOUND"),
    ].join("\n"),
  );
});

test("a process or a thread of a base that gets only NODE_OPTIONS loads the modules of the base", async (context) => {
  const main = await start(
    context,
    "require",
    () => "./own.cjs",
    both({ "own.cjs": 'require("installed"); globalThis.own = "own";' }),
  );
  const shown = JSON.stringify("console.log(globalThis.own)");
  assert.equal(
    await main(`import { Worker } from "node:worker_threads";
      import { execFileSync } from "node:child_process"; import { once } from "node:events";
      const { NODE_OPTIONS, SystemRoot } = process.env;
      const env = { NODE_OPTIONS, ...(SystemRoot && { SystemRoot }) };
      console.log(String(execFileSync(process.execPath, ["-e", ${shown}], { env })).trim());
      await once(new Worker(${shown}, { eval: true, env }), "exit");`),
    "own\nown",
  );
});

test("a module of NODE_OPTIONS searches only the folders that it names", async (context) => {
  const main = await start(
    context,
    "require",
    () => "./own.cjs",
    both({
      "own.cjs": `const ask = (folder) => {
        try { return require.resolve("installed", { paths: [folder] }) && "found"; }
        catch ({ code }) { return code; }
      };
      globalThis.asked = [ask(require("node:os").tmpdir()), ask(__dirname)].join(" ");`,
    }),
  );
  assert.equal(
    await main("console.log(globalThis.asked);"),
    "MODULE_NOT_FOUND found",
  );
});

test("a hook of a base sees no condition of Mokly", async (context) => {
  const main = await start(
    context,
    "import",
    () => "./own.mjs",
    both({
      "own.mjs": `import "installed"; import { registerHooks } from "node:module";
        globalThis.seen = new Set();
        registerHooks({ resolve(name, context, next) {
          for (const condition of context.conditions) globalThis.seen.add(condition);
          return next(name, context);
        } });`,
    }),
  );
  const seen = await main(`import { createRequire } from "node:module";
    await import("./own.mjs?again"); createRequire(import.meta.url)("node:fs");
    console.log([...globalThis.seen].join());`);
  assert.match(seen, /^(?!.*mokly).*node/);
});

test("a module of NODE_OPTIONS gets a workspace package by the manifest of the base", async (context) => {
  const main = await start(
    context,
    "import",
    () => "./own.mjs",
    {
      ...both({
        "own.mjs": `import one from "@fixture/one"; import two from "@fixture/two/sub.js"; import three from "@fixture/three";
          import { createRequire } from "node:module"; const require = createRequire(import.meta.url);
          let hidden = "found"; try { require("@fixture/one/hidden"); } catch ({ code }) { hidden = code; }
          globalThis.own = [one, two, three, require("@fixture/one"), require("@fixture/three"), hidden].join(" ");`,
        "one/old.js": 'module.exports = "old";',
        "one/new.js": 'module.exports = "new";',
        "three/old.js": 'module.exports = "main";',
      }),
      "base/one/package.json":
        '{ "name": "@fixture/one", "exports": "./old.js" }',
      "work/one/package.json":
        '{ "name": "@fixture/one", "exports": { ".": "./new.js", "./hidden": "./new.js" } }',
      "base/two/package.json": '{ "name": "@fixture/two" }',
      "work/two/package.json": '{ "name": "@fixture/two", "type": "module" }',
      "base/two/sub.js": 'module.exports = "base";',
      "work/two/sub.js": 'export default "work";',
      "base/three/package.json":
        '{ "name": "@fixture/three", "main": "./old.js" }',
      "work/three/package.json":
        '{ "name": "@fixture/three", "main": "./new.js" }',
      "work/three/new.js": 'module.exports = "work";',
    },
    {
      "work/node_modules/@fixture/one": "work/one",
      "work/node_modules/@fixture/two": "work/two",
      "work/node_modules/@fixture/three": "work/three",
    },
  );
  assert.equal(
    await main("console.log(globalThis.own);"),
    "old base main old main MODULE_NOT_FOUND",
  );
});

test("a request of a base keeps its conditions for an installed package", async (context) => {
  const main = await start(context, "require", () => "./own.cjs", {
    ...both({
      "own.cjs": `globalThis.own = require(require("node:module")._resolveFilename(
        "chosen", module, false, { conditions: new Set(["picked"]) }));`,
    }),
    "work/node_modules/chosen/package.json":
      '{ "exports": { "picked": "./picked.js", "default": "./default.js" } }',
    "work/node_modules/chosen/picked.js": 'module.exports = "picked";',
  });
  assert.equal(await main("console.log(globalThis.own);"), "picked");
});
