import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { createRequire, registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { pathToFileURL } from "node:url";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import type { ReviewFixture } from "./fixtures/vite_review.js";
import { link, nativeRoot, write } from "./helpers/native_resolution.js";

/** Whether Node itself runs the hooks for `require.resolve`. Then no resolver sees the call. */
const nodeRunsHooks = ((runs = false) => {
  const probe = registerHooks({
    resolve(specifier, context, next) {
      runs = true;
      return next(specifier, context);
    },
  });
  createRequire(import.meta.url).resolve("react");
  probe.deregister();
  return runs;
})();

/** Calls of `require.resolve`, and the file of the selected copy that each one finds. */
const calls: [call: string, file: string][] = [
  ['("react")', "react/index.js"],
  ['("react", { paths: undefined })', "react/index.js"],
  ['("react", { paths: [__dirname] })', "react/index.js"],
  ['("react", { paths: [process.cwd()] })', "react/index.js"],
  ['("react", { paths: ["/no-folder"] })', "react/index.js"],
  ['("react-dom")', "react-dom/index.js"],
  ['("react-dom", { paths: [process.cwd()] })', "react-dom/index.js"],
  ['("react-dom/server")', "react-dom/server.js"],
  ['("react/jsx-runtime")', "react/jsx-runtime.js"],
  ['("react/jsx-dev-runtime")', "react/jsx-dev-runtime.js"],
  ['("react/package.json")', "react/package.json"],
];

/** An alias that selects a second React, and a page that shows `expression`. */
async function foundFixture(
  context: TestContext,
  side: "head" | "base",
  expression: string,
  env?: NodeJS.ProcessEnv,
): Promise<ReviewFixture & { selected: string }> {
  const fixture = await reviewFixture(context, side, "vite", env);
  const packages = path.join(fixture.parent, "packages");
  const found = path.join(packages, "node_modules/fixture-found");
  const selected = path.join(found, "selected/node_modules");
  for (const name of ["react", "react-dom", "scheduler"]) {
    const installed = path.resolve("node_modules", name);
    await link(installed, path.join(packages, "node_modules", name));
    await fs.cp(installed, path.join(selected, name), { recursive: true });
  }
  fixture.params.moduleResolution.packageRoots.unshift(packages);
  await write(path.join(found, "package.json"), '{"name":"fixture-found"}');
  await write(
    path.join(found, "index.js"),
    `const found = (find) => { try { return find(); } catch (error) { return error.code ?? error.message; } };
exports.files = () => [${calls.map(([call]) => `() => require.resolve${call}`).join(", ")}].map(found);
exports.load = () => require(require.resolve("react"));
exports.direct = () => require("node:module")._resolveFilename("react", module, false, undefined);
exports.renamed = () => require.resolve("fixture-renamed");
exports.searched = (folder) => found(() => require.resolve("react", { paths: [folder, __dirname + "/broken"] }));`,
  );
  const alias = ["react", "react-dom"].map((find) => ({
    find,
    replacement: path.join(selected, find),
  }));
  await fixture.write(
    "vite.config.mjs",
    `export default { resolve: { alias: ${JSON.stringify(alias)} } };`,
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      `encodeURIComponent(JSON.stringify(${expression}))`,
      `import { createRequire } from "node:module"; import React from "react"; import * as found from "fixture-found";
       const require = createRequire(import.meta.url);`,
    ),
  );
  return { ...fixture, selected };
}

async function shown(fixture: ReviewFixture): Promise<unknown> {
  const { html } = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  return JSON.parse(decodeURIComponent(/<body>(.*)<\/body>/.exec(html)![1]!));
}

for (const side of ["head", "base"] as const)
  test(`an installed package finds the selected React with \`require.resolve\` on the ${side}`, async (context) => {
    const fixture = await foundFixture(
      context,
      side,
      "[found.files(), found.load() === React]",
    );
    const files = calls.map(([, file]) => path.join(fixture.selected, file));
    assert.deepEqual(await shown(fixture), [files, true]);
  });

test("a project file, and a direct call of the resolver of Node, get the answer of Node", async (context) => {
  const fixture = await foundFixture(
    context,
    "head",
    '[require.resolve("react"), found.direct()]',
  );
  const file = await fs.realpath(path.resolve("node_modules/react/index.js"));
  assert.deepEqual(await shown(fixture), [file, file]);
});

test("a Vite base selects React without a search behind the folder that has it", async (context) => {
  const fixture = await foundFixture(
    context,
    "base",
    "found.searched(process.cwd())",
  );
  const broken = "packages/node_modules/fixture-found/broken/node_modules";
  await write(
    path.join(fixture.parent, broken, "react/package.json"),
    "{ invalid",
  );
  assert.equal(
    await shown(fixture),
    path.join(fixture.selected, "react/index.js"),
  );
});

/** The environment of a process with a resolver of the project that runs `script` first. */
async function resolver(
  context: TestContext,
  script: string,
): Promise<NodeJS.ProcessEnv> {
  const preload = path.join(await nativeRoot(context), "preload.cjs");
  await write(
    preload,
    `const Module = require("node:module");
const native = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  if (request === "react" && /fixture-found.index/.test(parent.filename)) { ${script} }
  return native.call(this, request, parent, ...rest);
};`,
  );
  return {
    ...process.env,
    NODE_OPTIONS: `--import=${pathToFileURL(preload).href}`,
  };
}

test("a resolver of the project can refuse React where Node runs no hook", async (context) => {
  const env = await resolver(context, 'throw new Error("refused");');
  const fixture = await foundFixture(context, "head", "found.files()[0]", env);
  assert.equal(
    await shown(fixture),
    nodeRunsHooks ? path.join(fixture.selected, "react/index.js") : "refused",
  );
});

for (const side of ["head", "base"] as const)
  test(`a resolver of the project finds the React of another package on the ${side}`, async (context) => {
    const env = await resolver(
      context,
      `const other = Module.createRequire(parent.filename.replace("index.js", "other/index.js"));
       if (!/other.node_modules.react/.test(other.resolve("react"))) throw new Error("selected");`,
    );
    const fixture = await foundFixture(context, side, "found.files()[0]", env);
    const other = "packages/node_modules/fixture-found/other/node_modules";
    await write(path.join(fixture.parent, other, "react/index.js"), "");
    assert.equal(
      await shown(fixture),
      path.join(fixture.selected, "react/index.js"),
    );
  });

test("a name that a later resolver of the project changes to React keeps the answer of Node", async (context) => {
  const fixture = await foundFixture(context, "head", "found.renamed()");
  await fixture.write(
    "resolver.mjs",
    `import Module from "node:module";
const native = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return native.call(this, request === "fixture-renamed" ? "react" : request, ...rest);
};`,
  );
  await fixture.write(
    "vite.config.mjs",
    `import "./resolver.mjs";\n${await fs.readFile(path.join(fixture.root, "vite.config.mjs"), "utf8")}`,
  );
  const file = await fs.realpath(path.resolve("node_modules/react/index.js"));
  assert.equal(await shown(fixture), file);
});

test("a repository React that the selected one replaces is no file of the render", async (context) => {
  const fixture = await foundFixture(context, "head", "found.files()[0]");
  const installed = path.join(fixture.parent, "packages/node_modules/react");
  await fs.rm(installed);
  await fixture.write("local-react/index.js", "");
  await link(path.join(fixture.root, "local-react"), installed);
  const { html, repositoryLoads } = await fixture.render(
    await fixture.compile(),
  );
  await fixture.sidecar.call("shutdown");
  const selected = path.join(fixture.selected, "react/index.js");
  assert.ok(html.includes(encodeURIComponent(selected)), html);
  assert.deepEqual(Object.keys(repositoryLoads ?? {}), []);
});
