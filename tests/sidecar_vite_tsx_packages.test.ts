import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { fileDigest } from "../packages/mokly/src/sidecar/file-digests.js";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { link, write } from "./helpers/native_resolution.js";

/** The sources of the workspace packages that a TypeScript PostCSS config loads. */
const sources = (value: string) => ({
  "packages/text/package.json":
    '{ "name": "text", "exports": "./index.mts", "imports": { "#own": "./own.ts", "#plain": "plain" } }',
  "packages/text/index.mts": `import { own } from "#own";
import { plain } from "#plain";
enum Text { End = "." }
export const text: string = own + plain + Text.End;`,
  "packages/text/own.ts": `enum Own { Main = "${value}" } export const own: string = Own.Main;`,
  "packages/plain/package.json": '{ "name": "plain" }',
  "packages/plain/index.js":
    'exports.plain = require("typed").typed + require("installed") + require("shared");',
  "packages/shared/package.json": '{ "name": "shared" }',
  "packages/shared/index.js":
    "module.exports = globalThis.shares = (globalThis.shares ?? 0) + 1;",
  "packages/caller/package.json": '{ "name": "caller" }',
  "packages/caller/index.js":
    'exports.caller = module.parent.filename.includes("?namespace=");',
  "packages/broken/package.json": '{ "name": "broken" }',
  "packages/broken/index.js":
    'throw new Error("broken" + (globalThis.tries = (globalThis.tries ?? 0) + 1));',
  "packages/typed/package.json": '{ "name": "typed", "main": "index.cts" }',
  "packages/typed/index.cts":
    'enum Typed { Main = "typed" } exports.typed = Typed.Main;',
  "tools/package.json": "{}",
  "tools/used.ts":
    'import { indexed } from "indexed"; export const used: string = indexed;',
  "packages/indexed/package.json": '{ "name": "indexed" }',
  "packages/indexed/index.ts":
    'enum Indexed { Main = "-indexed" } export const indexed: string = Indexed.Main;',
});

async function packagesFixture(context: TestContext, side: "head" | "base") {
  const fixture = await reviewFixture(context, side);
  const [head] = fixture.params.repositoryRoots;
  assert.ok(head);
  if (side === "base")
    fixture.params.moduleResolution.packageRoots.unshift(head);
  const modules = path.join(head, "node_modules");
  await fs.unlink(modules);
  for (const name of ["vite", "react", "react-dom", "tsx"])
    await link(path.resolve("node_modules", name), path.join(modules, name));
  for (const name of [
    "text",
    "plain",
    "typed",
    "indexed",
    "shared",
    "caller",
    "broken",
  ])
    await link(path.join(head, "packages", name), path.join(modules, name));
  await write(
    path.join(modules, "installed/package.json"),
    '{ "name": "installed" }',
  );
  await write(
    path.join(modules, "installed/index.js"),
    "module.exports = globalThis.loads = (globalThis.loads ?? 0) + 1;",
  );
  await write(
    path.join(modules, "wrapped/package.json"),
    '{ "name": "wrapped" }',
  );
  await write(
    path.join(modules, "wrapped/index.js"),
    'exports.wrapped = "-" + require("typed").typed;',
  );
  for (const [root, value] of [
    [head, "head"],
    [fixture.root, side],
  ] as const)
    for (const [file, text] of Object.entries(sources(value)))
      await write(path.join(root, file), text);
  await fixture.write(
    "vite.config.mjs",
    `import { createRequire } from "node:module";
import "installed";
import { tsImport } from "tsx/esm/api";
createRequire(import.meta.url)("shared");
const { used, default: main } = await tsImport("./tools/used.ts", import.meta.url);
globalThis.used = used ?? main.used;
export default {};`,
  );
  await fixture.write(
    "postcss.config.ts",
    `import fs from "node:fs";
import { text } from "text";
import { wrapped } from "wrapped";
import { caller } from "caller";
enum Name { Plugin = "text" }
let broken;
try { require("broken"); } catch (error) { broken = error.message; }
const readable = fs.existsSync(require.resolve("typed"));
export default { plugins: [{
  postcssPlugin: Name.Plugin,
  Declaration(node: { value: string }) { node.value = text + wrapped + globalThis.used + caller + broken + readable; },
}] };`,
  );
  await fixture.write("src/review.css", "body { --text: x; }");
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage("css", 'import css from "./review.css?inline";'),
  );
  return fixture;
}

const [major = 0, minor = 0] = process.versions.node.split(".").map(Number);
/** Before Node 24.15, `tsx` answers `require.resolve` itself, with its query in the name. */
const readable = major > 24 || (major === 24 && minor >= 15);

for (const side of ["head", "base"] as const)
  test(`a TypeScript PostCSS config of the Vite ${side} loads TypeScript workspace packages`, async (context) => {
    const fixture = await packagesFixture(context, side);
    const bundle = await fixture.compile();
    const { html } = await fixture.render(bundle);
    await fixture.sidecar.call("shutdown");
    // The Vite config and the PostCSS config share each package that Node can load.
    const expected = `<body>body { --text: ${side}typed11.-typed-indexedtruebroken1${readable}; }</body>`;
    assert.ok(html.includes(expected), html);
    const { metadataInputs } = bundle.compiled;
    for (const file of Object.keys(sources(side)))
      assert.equal(
        metadataInputs[file],
        await fileDigest(path.join(fixture.root, file)),
        file,
      );
    assert.deepEqual(
      Object.keys(metadataInputs).filter((file) => file.includes("?")),
      [],
    );
  });
