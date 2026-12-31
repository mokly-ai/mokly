import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { link, write } from "./helpers/native_resolution.js";

/** A base whose installation and `color` workspace package are in the working tree. */
async function baseFixture(context: TestContext) {
  const fixture = await reviewFixture(context, "base");
  const [head] = fixture.params.repositoryRoots;
  assert.ok(head);
  fixture.params.moduleResolution.packageRoots.unshift(head);
  const modules = path.join(head, "node_modules");
  await fs.unlink(modules);
  for (const name of ["vite", "react", "react-dom"])
    await link(path.resolve("node_modules", name), path.join(modules, name));
  await link(path.join(head, "packages/color"), path.join(modules, "color"));
  for (const [root, color] of [
    [head, "blue"],
    [fixture.root, "red"],
  ] as const) {
    const folder = path.join(root, "packages/color");
    await write(path.join(folder, "package.json"), '{ "name": "color" }');
    await write(path.join(folder, "index.js"), plugin("--color", color));
  }
  await write(path.join(modules, "size/index.js"), plugin("--size", "2"));
  await fixture.write("src/review.css", "body { --color: x; --size: x; }");
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage("css", 'import css from "./review.css?inline";'),
  );
  return { ...fixture, modules };
}

function plugin(property: string, value: string): string {
  return `module.exports = () => ({
  postcssPlugin: ${JSON.stringify(property)},
  Declaration(node) {
    if (node.prop === ${JSON.stringify(property)}) node.value = ${JSON.stringify(value)};
  },
});
module.exports.postcss = true;`;
}

test("a Vite base loads the PostCSS plugins that a config names as text", async (context) => {
  const fixture = await baseFixture(context);
  await fixture.write(
    "postcss.config.cjs",
    "module.exports = { plugins: { color: {}, size: {} } };",
  );
  const { html } = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  assert.match(html, /<body>body { --color: red; --size: 2; }<\/body>/);
});

test("a PostCSS plugin that no installation of a Vite base has keeps the error of Node", async (context) => {
  const fixture = await baseFixture(context);
  await fixture.write(
    "postcss.config.cjs",
    'module.exports = { plugins: { "no-plugin": {} } };',
  );
  await assert.rejects(
    fixture.compile(),
    /Loading PostCSS Plugin failed: Cannot find module 'no-plugin'/,
  );
});

test("`require.resolve` on a Vite base gives the repository files of the base", async (context) => {
  const fixture = await baseFixture(context);
  const files = `[
  require.resolve("color"),
  require.resolve("color", { paths: ["/no-folder", __dirname] }),
  require.resolve("size"),
]`;
  await write(
    path.join(fixture.modules, "installed/index.js"),
    `module.exports = ${files};`,
  );
  await fixture.write(
    "vite.config.mjs",
    `import { createRequire } from "node:module";
const [require, __dirname] = [createRequire(import.meta.url), import.meta.dirname];
export default { define: { FILES: JSON.stringify(${files}) } };`,
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      'FILES.concat(installed).join("|")',
      'import installed from "installed";',
    ),
  );
  const { html } = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  const color = path.join(fixture.root, "packages/color/index.js");
  const size = path.join(fixture.modules, "size/index.js");
  const expected = [color, color, size, color, color, size].join("|");
  assert.ok(html.includes(`<body>${expected}</body>`), html);
});
