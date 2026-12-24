import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { PageResult } from "../packages/mokly/src/generated/sidecar/PageResult.js";

import { reviewPage } from "./fixtures/vite_review.js";
import {
  link,
  nativeParams,
  nativeRoot,
  packageAt,
  write,
} from "./helpers/native_resolution.js";
import { installBindings, startSidecar } from "./helpers/sidecar.js";

/** Each `compile` renders a new generation in one sidecar process. */
async function runtimePage(context: TestContext) {
  const root = await nativeRoot(context);
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  const render = async (generation: string) => {
    const { html } = await sidecar.call<PageResult>("renderPage", {
      generation,
      handle: "entry.mjs#page",
    });
    return /<body>(.*)<\/body>/.exec(html)?.[1];
  };
  return {
    root,
    sidecar,
    write: (file: string, text: string) => write(path.join(root, file), text),
    async compile(expression: string, imports = "") {
      await write(
        path.join(root, "entry.mjs"),
        reviewPage(expression, imports),
      );
      const { generation } = await sidecar.call<BundleResult>(
        "bundle",
        nativeParams(root),
      );
      await installBindings(sidecar, generation);
      return () => render(generation);
    },
  };
}

const esModule = `
  import { loads } from "installed";
  import { value } from "./neighbor.js";
  import common, { data } from "./common.cjs";
  export const text = [value, data, common.same, "installed " + loads].join();`;

for (const [scenario, manifest, files] of [
  [
    "CommonJS build",
    { main: "build.cjs" },
    {
      "build.cjs": `const common = require("./common.cjs");
        exports.text = [require("./neighbor.cjs").value, common.data, common.same,
          "installed " + require("installed").loads].join();`,
    },
  ],
  [
    "ES module build",
    { type: "module", exports: "./build.js" },
    { "build.js": esModule },
  ],
  [
    "ES module build without a package type",
    { main: "build.js" },
    { "build.js": esModule },
  ],
] as const) {
  test(`each generation loads the current files of a run-time ${scenario}`, async (context) => {
    const page = await runtimePage(context);
    await page.write(
      "packages/local/package.json",
      JSON.stringify({ name: "local", ...manifest }),
    );
    for (const [file, text] of Object.entries(files))
      await page.write(`packages/local/${file}`, text);
    await page.write(
      "packages/local/common.cjs",
      `const json = require("./data.json");
       exports.data = json.value;
       const { createRequire } = require("node:module");
       exports.same = require("./data.json") === json &&
         createRequire(__filename)("./data.json") === json &&
         require.cache[__filename] === module;`,
    );
    await link(
      path.join(page.root, "packages/local"),
      path.join(page.root, "node_modules/local"),
    );
    await packageAt(
      path.join(page.root, "node_modules/installed"),
      "installed",
      "exports.loads = globalThis.loads = (globalThis.loads ?? 0) + 1;",
      "index.cjs",
    );
    const edit = async (value: string) => {
      await page.write(
        "packages/local/neighbor.js",
        `export const value = "${value}";`,
      );
      await page.write(
        "packages/local/neighbor.cjs",
        `exports.value = "${value}";`,
      );
      await page.write("packages/local/data.json", JSON.stringify({ value }));
    };
    const text = 'require(["lo", "cal"].join("")).text';

    await edit("before");
    const first = await page.compile(text);
    assert.equal(await first(), "before,before,true,installed 1");
    await edit("after");
    const second = await page.compile(`"" + ${text}`);
    assert.equal(await second(), "after,after,true,installed 1");
    assert.equal(await first(), "before,before,true,installed 1");
    await page.sidecar.call("shutdown");
  });
}

test("an installed package shares the React of a workspace package with the bundle", async (context) => {
  const page = await runtimePage(context);
  const react = await packageAt(
    path.join(page.root, "packages/react"),
    "react",
    "exports.hooks = {}; exports.createContext = () => ({});",
    "index.cjs",
  );
  await link(react, path.join(page.root, "node_modules/react"));
  await packageAt(
    path.join(page.root, "node_modules/renderer"),
    "renderer",
    'exports.hooks = require("react").hooks;',
    "index.cjs",
  );
  const render = await page.compile(
    'require(["render", "er"].join("")).hooks === React.hooks',
    'import * as React from "react";',
  );
  assert.equal(await render(), "true");
  await page.sidecar.call("shutdown");
});

test("an ES module of each generation gets its own imports with their authored names and URLs", async (context) => {
  const page = await runtimePage(context);
  await page.write(
    "common.cjs",
    `const globalThis = { scope: "own" };
     const arguments = { scope: "scope" };
     module.exports = require("./leaf.cjs");
     module.exports.scope = globalThis.scope + " " + arguments.scope;`,
  );
  await packageAt(
    path.join(page.root, "node_modules/installed"),
    "installed",
    'exports.names = Object.keys(require("../../leaf.cjs")).join();',
    "index.cjs",
  );
  await page.write("query.js", "export const loaded = {};");
  const edit = async (value: string) => {
    await page.write("leaf.cjs", `exports.${value} = "${value}";`);
    await page.write(
      "index.mjs",
      `import common, { ${value} } from "./common.cjs";
       import { loaded as space } from "./query.js?text=a%20b";
       import { loaded as plus } from "./query.js?text=a+b";
       export const text = [${value}, common.scope, space === plus].join();`,
    );
  };
  const text = `require(["install", "ed"].join("")).names + "," +
    require(["./index", "mjs"].join(".")).text`;

  await edit("before");
  const first = await page.compile(text);
  assert.equal(await first(), "before,before,own scope,false");
  await edit("after");
  const second = await page.compile(`"" + ${text}`);
  assert.equal(await second(), "before,after,own scope,false");
  await page.sidecar.call("shutdown");
});

test("a released generation frees its CommonJS modules, and a resolved URL imports the same module", async (context) => {
  const root = await nativeRoot(context);
  await write(path.join(root, "common.cjs"), "exports.value = {};");
  await write(
    path.join(root, "index.mjs"),
    `export const url = import.meta.resolve("./common.cjs");
     export const load = () => import(url);
     export const own = () => import("./common.cjs");`,
  );
  const modules = path.resolve(
    "packages/mokly/dist/sidecar/generation-modules.js",
  );
  await write(
    path.join(root, "run.mjs"),
    `import { createRequire } from "node:module";
     import { setImmediate } from "node:timers/promises";
     import { GenerationModules } from ${JSON.stringify(pathToFileURL(modules).href)};
     const file = (name) => import.meta.dirname + "/" + name;
     const generation = () =>
       new GenerationModules(createRequire(import.meta.url), () => true);
     const { load, own } = generation().load(file("index.mjs"));
     await setImmediate();
     const same = (await load()).default === (await own()).default;
     const released = (() => {
       const modules = generation();
       modules.load(file("index.mjs"));
       return new WeakRef(modules.load(file("common.cjs")));
     })();
     await setImmediate();
     gc();
     console.log(same, released.deref() === undefined);`,
  );
  const { stdout } = await promisify(execFile)(process.execPath, [
    "--expose-gc",
    path.join(root, "run.mjs"),
  ]);
  assert.equal(stdout, "true true\n");
});
