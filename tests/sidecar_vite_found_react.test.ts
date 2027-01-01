import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { pathToFileURL } from "node:url";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import type { ReviewFixture } from "./fixtures/vite_review.js";
import { link, nativeRoot, write } from "./helpers/native_resolution.js";

const [major = 0, minor = 0] = process.versions.node.split(".").map(Number);
/** Whether Node itself runs the hooks for `require.resolve`. Then no resolver sees the call. */
const nodeRunsHooks = major > 24 || (major === 24 && minor >= 15);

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
exports.load = () => require(require.resolve("react"));`,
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

test("a project file finds the React of its folder with `require.resolve`", async (context) => {
  const fixture = await foundFixture(
    context,
    "head",
    'require.resolve("react")',
  );
  assert.equal(
    await shown(fixture),
    await fs.realpath(path.resolve("node_modules/react/index.js")),
  );
});

test("a resolver of the project can refuse React where Node runs no hook", async (context) => {
  const preload = path.join(await nativeRoot(context), "preload.cjs");
  await write(
    preload,
    `const Module = require("node:module");
const native = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  if (request === "react" && /fixture-found/.test(parent.filename)) throw new Error("refused");
  return native.call(this, request, parent, ...rest);
};`,
  );
  const fixture = await foundFixture(context, "head", "found.files()[0]", {
    ...process.env,
    NODE_OPTIONS: `--import=${pathToFileURL(preload).href}`,
  });
  assert.equal(
    await shown(fixture),
    nodeRunsHooks ? path.join(fixture.selected, "react/index.js") : "refused",
  );
});
