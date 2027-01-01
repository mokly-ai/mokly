import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import type { TestContext } from "node:test";

import { link, write } from "../helpers/native_resolution.js";

import { reviewFixture, reviewPage } from "./vite_review.js";
import type { ReviewFixture } from "./vite_review.js";

/** A base whose installation and `color` workspace package are in the working tree. */
export async function baseFixture(
  context: TestContext,
  env = process.env,
): Promise<ReviewFixture & { head: string; modules: string }> {
  const fixture = await reviewFixture(context, "base", "vite", env);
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
  return { ...fixture, head, modules };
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
