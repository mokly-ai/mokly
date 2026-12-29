import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { link, write } from "./helpers/native_resolution.js";

const linked = ["counter", "values"];

/** Two installed packages that load the packages of the repository through Node. */
async function installedPackages(context: TestContext, side: "head" | "base") {
  const fixture = await reviewFixture(context, side);
  const [head] = fixture.params.repositoryRoots;
  assert.ok(head);
  fixture.params.moduleResolution.packageRoots.unshift(head);
  const modules = path.join(head, "node_modules");
  await fs.unlink(modules);
  for (const name of ["vite", "react", "react-dom"])
    await link(path.resolve("node_modules", name), path.join(modules, name));
  for (const name of linked)
    await link(path.join(head, "packages", name), path.join(modules, name));
  await write(
    path.join(modules, "third/index.js"),
    'module.exports = "third";',
  );
  await write(
    path.join(modules, "required/index.js"),
    `exports.counter = require(["coun", "ter"].join(""));
     exports.value = require("values/value");`,
  );
  await write(
    path.join(modules, "imported/package.json"),
    '{ "type": "module", "exports": "./index.js" }',
  );
  await write(
    path.join(modules, "imported/index.js"),
    `export { default as counter } from "counter";
     export const { default: value } = await import("values/value");`,
  );
  const sides = { [head]: "head", [fixture.root]: side };
  for (const [root, text] of Object.entries(sides)) {
    await write(
      path.join(root, "packages/counter/package.json"),
      '{ "name": "counter" }',
    );
    await write(
      path.join(root, "packages/counter/index.js"),
      `const { inner } = require("./inner");
       let count = 0;
       exports.React = require("react");
       exports.next = () => [inner, require("third"), ++count].join("-");`,
    );
    await write(
      path.join(root, "packages/counter/inner.js"),
      `exports.inner = ${JSON.stringify(text)};`,
    );
    await write(
      path.join(root, "packages/values/package.json"),
      '{ "name": "values", "exports": { "./value": "./dist/value.js" } }',
    );
  }
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      `[required.value, imported.value, required.counter.next(), imported.counter.next(), required.counter.React === React].join()`,
      `import React from "react";
       import required from "required";
       import * as imported from "imported";`,
    ),
  );
  const values = (root: string, file: string, text: string) =>
    write(path.join(root, "packages/values", file), text);
  await values(head, "dist/value.js", 'module.exports = "head value";');
  return { ...fixture, head, values };
}

for (const [side, body] of [
  ["head", "head value,head value,head-third-1,head-third-2,true"],
  ["base", "base value,base value,base-third-1,base-third-2,true"],
] as const)
  test(`installed packages load the repository files of the Vite ${side} once`, async (context) => {
    const fixture = await installedPackages(context, side);
    if (side === "base")
      await fixture.values(
        fixture.root,
        "dist/value.js",
        'module.exports = "base value";',
      );
    const result = await fixture.render(await fixture.compile());
    await fixture.sidecar.call("shutdown");
    assert.match(result.html, new RegExp(`<body>${body}</body>`));
  });

test("an installed package loads the source of a build that the Vite base lacks", async (context) => {
  const fixture = await installedPackages(context, "base");
  await fixture.values(
    fixture.root,
    "src/value.js",
    'module.exports = "base source";',
  );
  const result = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  assert.match(result.html, /<body>base source,base source,base-third-1,/);
});

for (const [source, message] of [
  [
    "source/value.js",
    "node_modules/required/index.js: module packages/values/dist/value.js has no source in this side; set moduleResolution.sourcePackages for values",
  ],
  [
    "src/value.tsx",
    "node_modules/required/index.js: module packages/values/dist/value.js has no build in this side, and Node cannot load its source packages/values/src/value.tsx",
  ],
] as const)
  test(`an installed package never loads the head file for a base with only ${source}`, async (context) => {
    const fixture = await installedPackages(context, "base");
    await fixture.values(fixture.root, source, "export default 1;");
    const bundle = await fixture.compile();
    await assert.rejects(fixture.render(bundle), {
      code: "bundle-failed",
      message,
    });
    await fixture.sidecar.call("shutdown");
  });
