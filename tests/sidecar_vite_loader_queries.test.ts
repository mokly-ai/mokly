import assert from "node:assert/strict";
import test from "node:test";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";

test("the query that `tsx` adds to the first name for the Vite config is no part of an input", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write(
    "package.json",
    '{ "type": "module", "imports": { "#named": "./tools/named.ts" } }',
  );
  for (const name of ["theme", "named"])
    await fixture.write(
      `tools/${name}.ts`,
      `enum Name { Main = "${name}" } export const name: string = Name.Main;`,
    );
  // The `require` of `tsx` since 4.23.16 does the same for the module that calls it.
  await fixture.write(
    "tools/node_modules/caller/index.cjs",
    `const { Module } = require("node:module");
module.exports = (name, file) => {
  const caller = new Module(file);
  caller.filename = file;
  return caller.require(name);
};`,
  );
  await fixture.write(
    "vite.config.mjs",
    `import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { register } from "tsx/cjs/api";
const namespace = String(Date.now());
const load = createRequire(import.meta.url);
const call = load("./tools/node_modules/caller/index.cjs");
// Without \`tsx\`, this is the name of a file.
try { load(path.resolve("tools/plain?namespace=1")); } catch {}
register({ namespace });
fs.writeFileSync("tools/made.cts", "export const name: string = 'made'; // " + namespace);
const names = [path.resolve("tools/theme"), "#named", path.resolve("tools/made.cts")].map(
  (name) => call(name + "?namespace=" + namespace, fileURLToPath(import.meta.url)).name,
);
export default { define: { TEXT: JSON.stringify(names.join()) } };`,
  );
  await fixture.write("src/review.mockup.ts", reviewPage("TEXT"));
  const bundle = await fixture.compile();
  const { html } = await fixture.render(bundle);
  await fixture.sidecar.call("shutdown");
  assert.match(html, /<body>theme,named,made<\/body>/);
  const { metadataInputs } = bundle.compiled;
  const inputs = Object.keys(metadataInputs);
  assert.deepEqual(
    inputs.filter((file) => /namespace=\d{2}|made/.test(file)),
    [],
  );
  assert.equal(metadataInputs["tools/plain?namespace=1"], null);
  // `tsx` takes each of these files before `tools/theme.ts`.
  for (const file of ["tools/theme", "tools/theme.js", "tools/theme.tsx"])
    assert.equal(metadataInputs[file], null, file);
  for (const name of ["theme", "named"])
    assert.ok(metadataInputs[`tools/${name}.ts`], name);
});
