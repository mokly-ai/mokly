import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import type { ReviewFixture } from "./fixtures/vite_review.js";

const fresh = { code: "fresh-worker-required" };
const page = "src/review.mockup.ts";

/** Packages that use React, and a Vite setup that loads `loads` and selects another React. */
async function setupFixture(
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
    "jsx/package.json": '{"name":"fixture-jsx"}',
    "jsx/index.js": 'exports.jsx = require("react/jsx-runtime").jsx;',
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

const use = (fixture: ReviewFixture, expression: string, imports: string) =>
  fixture.write(
    page,
    reviewPage(
      `String(${expression})`,
      `import React from "react"; import DOM from "react-dom"; ${imports}`,
    ),
  );

/** Start the process that the core starts after a request for a fresh worker. */
async function restore(
  fixture: ReviewFixture,
  bundle: Awaited<ReturnType<ReviewFixture["compile"]>>,
): Promise<void> {
  await fixture.replaceWorker();
  await fixture.sidecar.call("restoreGeneration", {
    ...bundle,
    params: fixture.params,
  });
}

for (const [name, loads, imports, expression] of [
  [
    "a CommonJS package",
    'import "fixture-common";',
    'import common from "fixture-common";',
    "common.React === React",
  ],
  [
    "an ES module package",
    'import "fixture-module";',
    'import * as module from "fixture-module";',
    "module.React === React",
  ],
  [
    "a package that imports it",
    'import "fixture-common";',
    'import over from "fixture-over";',
    "over.React === React",
  ],
  [
    "a package that the setup loads with the one that imports it",
    'import "fixture-over";',
    'import over from "fixture-over";',
    "over.React === React",
  ],
  [
    "another file of its folder",
    'import "fixture-common";',
    'import sibling from "fixture-common/sibling.js";',
    "sibling.React === React",
  ],
  [
    "a package that catches the error",
    'import "fixture-module";',
    'import caught from "fixture-common/caught.js";',
    "caught.React === React",
  ],
  [
    "a function that requires it in the render",
    'import "fixture-common";',
    'import late from "fixture-common/late.js";',
    "late.load() === React",
  ],
  [
    "a package that names another file in createRequire",
    'import "fixture-esm/anchor.js";',
    'import * as anchor from "fixture-esm/anchor.js";',
    "anchor.React === React",
  ],
  [
    "a package that names another loaded file in createRequire",
    'import "fixture-esm/plain.js"; import "fixture-esm/other.js";',
    'import * as other from "fixture-esm/other.js";',
    "other.React === React",
  ],
  [
    "a package that imports one React and requires another",
    'import "fixture-both";',
    'import * as both from "fixture-both";',
    "both.React === React",
  ],
  [
    "a package that the setup still loads",
    'import { gate } from "fixture-esm/gate.js"; void import("fixture-esm/slow.js"); await gate.started;',
    'import * as wait from "fixture-esm/wait.js";',
    "wait.React === React",
  ],
  [
    "React DOM",
    'import "fixture-dom";',
    'import dom from "fixture-dom";',
    "dom.createPortal === DOM.createPortal",
  ],
] as const)
  test(`a page gets the selected React after the setup loaded the package: ${name}`, async (context) => {
    const fixture = await setupFixture(context, loads);
    await use(fixture, expression, imports);
    const bundle = await fixture.compile();
    await assert.rejects(fixture.render(bundle), fresh);
    await restore(fixture, bundle);
    assert.match((await fixture.render(bundle)).html, /<body>true<\/body>/);

    // The next edit loads the setup in the process that holds the page.
    await use(fixture, `"edit " + (${expression})`, imports);
    const edited = await fixture.compile();
    assert.match((await fixture.render(edited)).html, /<body>edit true</);
    await fixture.sidecar.call("shutdown");
  });

test("a page gets the selected JSX runtime after the setup loaded the package", async (context) => {
  const fixture = await setupFixture(context, 'import "fixture-jsx";');
  const runtime = path.join(
    fixture.root,
    "selected/node_modules/react/jsx-runtime.js",
  );
  await use(
    fixture,
    "jsx.jsx === selected.jsx",
    `import jsx from "fixture-jsx"; import { createRequire } from "node:module";
     const selected = createRequire(import.meta.url)(${JSON.stringify(runtime)});`,
  );
  const bundle = await fixture.compile();
  await assert.rejects(fixture.render(bundle), fresh);
  await restore(fixture, bundle);
  assert.match((await fixture.render(bundle)).html, /<body>true<\/body>/);
  await fixture.sidecar.call("shutdown");
});

test("only a page that loads a React package of the setup needs a fresh worker", async (context) => {
  const fixture = await setupFixture(
    context,
    'import "fixture-common"; import "fixture-module";',
  );
  await use(fixture, "React.version.length > 0", "");
  const plain = await fixture.compile();
  assert.match((await fixture.render(plain)).html, /<body>true<\/body>/);

  await use(
    fixture,
    "over.React === React",
    'import over from "fixture-over";',
  );
  const bundle = await fixture.compile();
  await assert.rejects(fixture.render(bundle), fresh);
  await restore(fixture, bundle);
  assert.match((await fixture.render(bundle)).html, /<body>true<\/body>/);
  await fixture.sidecar.call("shutdown");
});

for (const [name, loads, file] of [
  [
    "only finds a React package of the setup with require.resolve",
    'import "fixture-module";',
    "fixture-common/found.js",
  ],
  [
    "only finds a React package of the setup with import.meta.resolve",
    'import "fixture-module";',
    "fixture-esm/found.js",
  ],
  [
    "loads the React that failed in the setup",
    'import "fixture-failed/setup.js";',
    "fixture-failed",
  ],
  [
    "loads a package of the setup whose React passes on the selected one",
    'import "fixture-passes";',
    "fixture-passes",
  ],
  [
    "loads another file of a package whose React the setup loaded first",
    `import { createRequire } from "node:module"; const load = createRequire(import.meta.url);
     load("react"); load("fixture-common");`,
    "fixture-common/sibling.js",
  ],
  [
    "loads a file that a package of the setup names in createRequire",
    'import "fixture-esm/plain.js"; import "fixture-esm/other.js";',
    "fixture-esm/holds.js",
  ],
] as const)
  test(`a page needs no fresh worker when it ${name}`, async (context) => {
    const fixture = await setupFixture(context, loads);
    await use(
      fixture,
      "used.React === React",
      `import * as used from "${file}";`,
    );
    const bundle = await fixture.compile();
    assert.match((await fixture.render(bundle)).html, /<body>true<\/body>/);
    await fixture.sidecar.call("shutdown");
  });

test("a React package of the setup needs no fresh worker without another React", async (context) => {
  const fixture = await setupFixture(context, "");
  await use(
    fixture,
    "over.React === React",
    'import over from "fixture-over";',
  );
  await fixture.write(
    "vite.config.mjs",
    'import "fixture-common"; export default {};',
  );
  const bundle = await fixture.compile();
  assert.match((await fixture.render(bundle)).html, /<body>true<\/body>/);
  await fixture.sidecar.call("shutdown");
});
