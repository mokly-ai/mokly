import assert from "node:assert/strict";
import test from "node:test";

import {
  config,
  entry,
  lateModules,
  transform,
  unexpected,
} from "./fixtures/vite_late_modules.js";
import { reviewPage } from "./fixtures/vite_review.js";

/** A plugin that makes two modules in a folder with a new name, loads one, and removes them. */
const made = (
  extension: string,
  source: string,
  inner: string,
  load: string,
) => `await (async () => {
  const folder = import.meta.dirname + "/tools/made-" + process.hrtime.bigint();
  const file = folder + "/entry.${extension}";
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(file, ${JSON.stringify(source)});
  fs.writeFileSync(folder + "/inner.${extension}", ${JSON.stringify(inner)});
  try { return (${load}).color; } finally { fs.rmSync(folder, { recursive: true }); }
})()`;

for (const [name, source] of [
  [
    "requires",
    made(
      "cjs",
      'exports.color = require("./inner.cjs");',
      'module.exports = "navy";',
      "load(file)",
    ),
  ],
  [
    "imports",
    made(
      "mjs",
      'export { color } from "./inner.mjs";',
      'export const color = "navy";',
      "await import(pathToFileURL(file).href)",
    ),
  ],
] as const)
  for (const expectedWrites of [undefined, unexpected])
    test(`a module that a plugin makes, ${name} and removes is no input ${expectedWrites ? "in Serve" : "in a build"}`, async (context) => {
      const { bundle, render, shutdown } = await lateModules(context, {
        "vite.config.mjs": config(
          transform(source),
          'const { pathToFileURL } = await import("node:url");',
        ),
      });
      const built = await bundle(expectedWrites);
      assert.match((await render(built)).html!, /navy/u);
      assert.deepEqual(
        Object.keys(built.compiled.metadataInputs).filter((file) =>
          file.startsWith("tools/"),
        ),
        [],
      );
      await shutdown();
    });

test("a later request leaves out the module that a tool made and removed for an earlier one", async (context) => {
  const { bundle, shutdown, write } = await lateModules(context, {
    "vite.config.mjs": config(
      transform("await (await import(maker)).color()"),
      'const maker = new URL("./tools/maker.mjs", import.meta.url).href;',
    ),
    "tools/maker.mjs": `import fs from "node:fs";
      import { pathToFileURL } from "node:url";
      export const color = async () => {
        const file = import.meta.dirname + "/made-" + process.hrtime.bigint() + ".mjs";
        fs.writeFileSync(file, 'export const color = "navy";');
        try { return (await import(pathToFileURL(file).href)).color; }
        finally { fs.rmSync(file); }
      };`,
  });
  for (const edit of [1, 2, 3]) {
    await write(entry, reviewPage(`__COLOR__ + ${edit}`));
    const { compiled } = await bundle(unexpected);
    assert.deepEqual(
      Object.keys(compiled.metadataInputs).filter((file) =>
        /^tools\/ma(de|ker)/u.test(file),
      ),
      ["tools/maker.mjs"],
    );
  }
  await shutdown();
});
