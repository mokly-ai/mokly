import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { fileDigest } from "../packages/mokly/src/sidecar/file-digests.js";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { link, write } from "./helpers/native_resolution.js";

for (const vite of ["vite", "vite-floor"] as const)
  test(`the setup of ${vite} records each import of a PostCSS config that loads slowly`, async (context) => {
    const fixture = await reviewFixture(context, "head", vite);
    const { root, write } = fixture;
    await write("src/review.mockup.ts", reviewPage('"entry"'));
    await write("tools/late.mjs", "export default [];");
    await write(
      "postcss.config.mjs",
      `await new Promise((resolve) => setTimeout(resolve, 1000));
const { default: plugins } = await import("./tools/late.mjs");
export default { plugins };`,
    );
    const { compiled } = await fixture.compile();
    assert.equal(
      compiled.metadataInputs["tools/late.mjs"],
      await fileDigest(`${root}/tools/late.mjs`),
    );
    await fixture.sidecar.call("shutdown");
  });

test("a PostCSS config that fails to load does not fail a page without a stylesheet", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.mockup.ts", reviewPage('"entry"'));
  await fixture.write("postcss.config.mjs", 'throw new Error("broken");');
  const page = await fixture.render(await fixture.compile());
  assert.match(JSON.stringify(page), /<body>entry<\/body>/);
  await fixture.sidecar.call("shutdown");
});

test("a file that a PostCSS config writes and imports is no input of the setup", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.mockup.ts", reviewPage('"entry"'));
  await fixture.write("tools/kept.cjs", "module.exports = [];");
  const future = Date.now() / 1000 + 3600;
  await fs.utimes(`${fixture.root}/tools/kept.cjs`, future, future);
  await fixture.write("tools/made.cjs", "module.exports = 'old';");
  await fixture.write(
    "postcss.config.cjs",
    `const fs = require("node:fs");
const made = require.resolve("./tools/made.cjs");
require(made);
fs.writeFileSync(made, "module.exports = " + JSON.stringify(process.hrtime.bigint().toString()));
delete require.cache[made];
require(made);
module.exports = { plugins: require("./tools/kept.cjs") };`,
  );
  const { compiled } = await fixture.compile();
  assert.ok("tools/kept.cjs" in compiled.metadataInputs);
  assert.ok(!("tools/made.cjs" in compiled.metadataInputs));
  await fixture.sidecar.call("shutdown");
});

test("an edit after the load of a PostCSS config, while the server still starts, fails the compile", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.mockup.ts", reviewPage('"entry"'));
  await fixture.write("tools/kept.mjs", "export default [];");
  await fixture.write(
    "postcss.config.mjs",
    'export { default as plugins } from "./tools/kept.mjs";',
  );
  await fixture.write(
    "vite.config.ts",
    `import fs from "node:fs";
export default {
  plugins: [{
    name: "slow-start",
    async configureServer() {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      fs.writeFileSync(${JSON.stringify(`${fixture.root}/tools/kept.mjs`)}, "export default [ ];");
    },
  }],
};`,
  );
  await assert.rejects(fixture.compile(), /changed during .*tools\/kept\.mjs/);
});

test("a slow PostCSS config of a base loads the repository files of its installed packages from the base", async (context) => {
  const fixture = await reviewFixture(context, "base");
  const [head] = fixture.params.repositoryRoots;
  assert.ok(head);
  fixture.params.moduleResolution.packageRoots.unshift(head);
  const modules = path.join(head, "node_modules");
  await fs.unlink(modules);
  for (const name of ["vite", "react", "react-dom"])
    await link(path.resolve("node_modules", name), path.join(modules, name));
  await link(path.join(head, "packages/color"), path.join(modules, "color"));
  await write(
    path.join(modules, "installed/index.js"),
    'module.exports = require("color");',
  );
  for (const [root, color] of [
    [head, "blue"],
    [fixture.root, "red"],
  ] as const) {
    const folder = path.join(root, "packages/color");
    await write(path.join(folder, "package.json"), '{ "name": "color" }');
    await write(
      path.join(folder, "index.js"),
      `module.exports = ${JSON.stringify(color)};`,
    );
  }
  await fixture.write("src/review.css", "body { color: green; }");
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      "[color, css].join()",
      'import color from "installed"; import css from "./review.css?inline";',
    ),
  );
  await fixture.write(
    "postcss.config.mjs",
    `await new Promise((resolve) => setTimeout(resolve, 1000));
const { default: color } = await import("installed");
export default {
  plugins: [{ postcssPlugin: "color", Declaration(node) { node.value = color; } }],
};`,
  );
  const bundle = await fixture.compile();
  const { html } = await fixture.render(bundle);
  assert.match(html, /<body>red,body { color: red; }<\/body>/);
  assert.equal(
    bundle.compiled.metadataInputs["packages/color/index.js"],
    await fileDigest(`${fixture.root}/packages/color/index.js`),
  );
  await fixture.sidecar.call("shutdown");
});

test("a TypeScript PostCSS config of a base loads its TypeScript helpers and the packages of the base", async (context) => {
  const fixture = await reviewFixture(context, "base");
  const [head] = fixture.params.repositoryRoots;
  assert.ok(head);
  fixture.params.moduleResolution.packageRoots.unshift(head);
  const modules = path.join(head, "node_modules");
  await fs.unlink(modules);
  for (const name of ["vite", "react", "react-dom"])
    await link(path.resolve("node_modules", name), path.join(modules, name));
  await link(path.join(head, "packages/size"), path.join(modules, "size"));
  for (const [root, size] of [
    [head, "1"],
    [fixture.root, "2"],
  ] as const) {
    const folder = path.join(root, "packages/size");
    await write(path.join(folder, "package.json"), '{ "name": "size" }');
    await write(path.join(folder, "index.js"), `module.exports = ${size};`);
  }
  await fixture.write("src/review.css", "body { --color: x; --size: x; }");
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage("css", 'import css from "./review.css?inline";'),
  );
  // Node cannot load an enum itself, so Vite uses `tsx`.
  await fixture.write("tools/color.ts", 'export enum Color { Main = "red" }');
  await fixture.write(
    "postcss.config.ts",
    `import { Color } from "./tools/color";
import size from "size";
export default {
  plugins: [{
    postcssPlugin: "values",
    Declaration(node: { prop: string; value: string }) {
      node.value = node.prop === "--size" ? String(size) : Color.Main;
    },
  }],
};`,
  );
  const { html } = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  assert.match(html, /<body>body { --color: red; --size: 2; }<\/body>/);
});

test("a PostCSS config that `tsx` loads gives equal inputs with the real names of its files", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.css", "body { color: green; }");
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage("css", 'import css from "./review.css?inline";'),
  );
  // Node cannot load an enum itself, so Vite uses `tsx`.
  await fixture.write("tools/kept.ts", 'export enum Color { Main = "red" }');
  await fixture.write("tools/again.ts", "export const again: number = 1;");
  await fixture.write(
    "postcss.config.ts",
    `import fs from "node:fs";
import { Color } from "./tools/kept";
import { again } from "./tools/again.js";
try { require("./tools/later"); } catch {}
fs.writeFileSync("tools/made.ts", "// " + process.hrtime.bigint() + "\\nexport const made: number = 2;");
const { made } = require("./tools/made");
enum Prefix { Name = "values" }
export default {
  plugins: [{
    postcssPlugin: Prefix.Name,
    Declaration(node: { value: string }) { node.value = [Color.Main, again, made].join(); },
  }],
};`,
  );
  const compiledInputs = async () => {
    const bundle = await fixture.compile();
    const { html } = await fixture.render(bundle);
    assert.match(html, /<body>body { color: red,1,2; }<\/body>/);
    await fixture.replaceWorker();
    return bundle.compiled.metadataInputs;
  };
  const inputs = await compiledInputs();
  assert.deepEqual(await compiledInputs(), inputs);
  await fixture.sidecar.call("shutdown");
  for (const file of ["postcss.config.ts", "tools/kept.ts", "tools/again.ts"])
    assert.equal(inputs[file], await fileDigest(`${fixture.root}/${file}`));
  // A new file with one of these names changes what `tsx` loads.
  for (const file of ["tools/later.ts", "tools/later/index.ts"])
    assert.equal(inputs[file], null);
  assert.ok(!("tools/made.ts" in inputs));
  assert.deepEqual(
    Object.keys(inputs).filter((file) => file.includes("?")),
    [],
  );
});

test(
  "a file with the query of `tsx` in its real name stays an input of the setup",
  { skip: process.platform === "win32" && "Windows allows no ? in a name" },
  async (context) => {
    const fixture = await reviewFixture(context);
    const name = "tools/plugins.cjs?namespace=1";
    await fixture.write("src/review.mockup.ts", reviewPage('"entry"'));
    await fixture.write(name, "module.exports = [];");
    await fixture.write(
      "postcss.config.cjs",
      `module.exports = { plugins: require("./${name}") };`,
    );
    const { compiled } = await fixture.compile();
    await fixture.sidecar.call("shutdown");
    assert.equal(
      compiled.metadataInputs[name],
      await fileDigest(`${fixture.root}/${name}`),
    );
  },
);
