import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import type { TestContext } from "node:test";

import { reviewFixture, reviewPage } from "./vite_review.js";
import type { ReviewFixture } from "./vite_review.js";

const page = "src/review.mockup.ts";

/** Packages that use React, and a Vite setup that loads `loads` and selects another React. */
export async function setupFixture(
  context: TestContext,
  loads: string,
): Promise<ReviewFixture> {
  const fixture = await reviewFixture(context);
  const selected = path.join(fixture.root, "selected/node_modules");
  for (const name of ["react", "react-dom", "scheduler"])
    await fs.cp(path.resolve("node_modules", name), path.join(selected, name), {
      recursive: true,
    });
  fixture.params.moduleResolution.packageRoots.unshift(
    path.join(fixture.root, "installed"),
  );
  const files = {
    "common/package.json": '{"name":"fixture-common"}',
    "common/index.js": 'exports.React = require("react");',
    "common/caught.js":
      'try { exports.React = require("fixture-module").React; } catch { exports.React = "lost"; }',
    "common/sibling.js": 'exports.React = require("react");',
    "common/late.js": 'exports.load = () => require("./index.js").React;',
    "common/found.js":
      'exports.file = require.resolve("fixture-module"); exports.React = require("react");',
    "module/package.json":
      '{"name":"fixture-module","type":"module","exports":"./index.js"}',
    "module/index.js": 'import React from "react"; export { React };',
    "esm/package.json": '{"name":"fixture-esm","type":"module"}',
    "esm/found.js":
      'export const file = import.meta.resolve("fixture-module"); export { default as React } from "react";',
    "esm/anchor.js": `import { createRequire } from "node:module";
      export const React = createRequire(new URL("./package.json", import.meta.url))("react");`,
    "esm/other.js": `import { createRequire } from "node:module";
      export const React = createRequire(import.meta.resolve("./plain.js"))("react");`,
    "esm/plain.js": "export {};",
    "esm/holds.js":
      'import "./plain.js"; export { default as React } from "react";',
    "both/package.json": '{"name":"fixture-both","type":"module"}',
    "both/index.js": `import { createRequire } from "node:module"; export { default as React } from "react";
      createRequire(import.meta.url)("react");`,
    "both/node_modules/react/package.json":
      '{"name":"react","exports":{"import":"./second.cjs","require":"./passes.cjs"}}',
    "both/node_modules/react/second.cjs": "exports.second = true;",
    "both/node_modules/react/passes.cjs": `module.exports = require(${JSON.stringify(path.join(selected, "react"))});`,
    "esm/gate.js":
      "export const gate = {}; gate.started = new Promise((run) => (gate.start = run)); gate.open = new Promise((run) => (gate.release = run));",
    "esm/slow.js": `import { gate } from "./gate.js"; gate.start(); await gate.open;
      export const { default: React } = await import("react");`,
    "esm/wait.js": `import { gate } from "./gate.js"; const slow = import("./slow.js");
      gate.release(); export const { React } = await slow;`,
    "failed/package.json": '{"name":"fixture-failed"}',
    "failed/setup.js": 'try { require("react"); } catch {}',
    "failed/index.js": 'exports.React = require("react");',
    "failed/node_modules/react/package.json": '{"name":"react"}',
    "failed/node_modules/react/index.js": 'throw new Error("not here");',
    "passes/package.json": '{"name":"fixture-passes"}',
    "passes/index.js": 'exports.React = require("react");',
    "passes/node_modules/react/package.json": '{"name":"react"}',
    "passes/node_modules/react/index.js": `module.exports = require(${JSON.stringify(path.join(selected, "react"))});`,
    "over/package.json": '{"name":"fixture-over"}',
    "over/index.js": 'exports.React = require("fixture-common").React;',
    "dom/package.json": '{"name":"fixture-dom"}',
    "dom/index.js": 'exports.createPortal = require("react-dom").createPortal;',
    "path/package.json": '{"name":"fixture-path"}',
    "path/index.js": 'exports.React = require(require.resolve("react"));',
    "path/folder.js":
      'const { dirname, relative } = require("node:path"); exports.React = require(relative(__dirname, dirname(require.resolve("react/package.json"))));',
    "path/asks.js": `exports.file = require.resolve("react");
      exports.version = require(require.resolve("react/package.json")).version;`,
    "path/fixed.js": `exports.version = require(${JSON.stringify(createRequire(import.meta.url).resolve("react"))}).version;`,
    "helper/package.json": '{"name":"fixture-helper"}',
    "helper/index.js": `const file = require("node:module")._resolveFilename("react", module);
      exports.version = require(file).version;`,
    "esm/path.js":
      'export const { default: React } = await import(import.meta.resolve("react"));',
    "esm/asks.js": `const file = import.meta.resolve("react/package.json") + "?data";
      const found = await import(file, { with: { type: "json" } });
      export default { version: found.default.version };`,
    "esm/resumes.js": `import { createRequire } from "node:module"; import { gate } from "./gate.js";
      const require = createRequire(import.meta.url); gate.start(); await gate.open;
      export const React = require(require.resolve("react"));`,
    "esm/waits.js": `import { gate } from "./gate.js"; const resumes = import("./resumes.js");
      gate.release(); export const { React } = await resumes;`,
    "jsx/package.json": '{"name":"fixture-jsx"}',
    "jsx/index.js": 'exports.jsx = require("react/jsx-runtime").jsx;',
    "jsx/path.js":
      'exports.jsx = require(require.resolve("react/jsx-runtime")).jsx;',
  };
  for (const [file, text] of Object.entries(files))
    await fixture.write(`installed/node_modules/fixture-${file}`, text);
  const alias = ["react", "react-dom"].map((find) => ({
    find,
    replacement: path.join(selected, find),
  }));
  await fixture.write(
    "vite.config.mjs",
    `${loads} export default { resolve: { alias: ${JSON.stringify(alias)} } };`,
  );
  return fixture;
}

/** Write a page that shows `expression`. */
export const use = (
  fixture: ReviewFixture,
  expression: string,
  imports: string,
) =>
  fixture.write(
    page,
    reviewPage(
      `String(${expression})`,
      `import React from "react"; import DOM from "react-dom"; ${imports}`,
    ),
  );

/** Start the process that the core starts after a request for a fresh worker. */
export async function restore(
  fixture: ReviewFixture,
  bundle: Awaited<ReturnType<ReviewFixture["compile"]>>,
): Promise<void> {
  await fixture.replaceWorker();
  await fixture.sidecar.call("restoreGeneration", {
    ...bundle,
    params: fixture.params,
  });
}
