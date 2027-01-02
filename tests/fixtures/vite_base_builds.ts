import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import type { TestContext } from "node:test";

import type { Definitions } from "../../packages/mokly/src/generated/sidecar/Definitions.js";
import { link, write } from "../helpers/native_resolution.js";
import { git } from "../helpers/static_changes.js";

import { reviewFixture, reviewPage } from "./vite_review.js";

export const build = "packages/local/dist/index.js";
export const source = "packages/local/source/index.js";
export const load = 'require("lab-local").label';

/**
 * A base with a page that shows the `value` of the installed package `reader`. Both sides have the
 * files of `sources`, and Git ignores the files of `ignored` in the working tree.
 */
export async function viteBase(
  context: TestContext,
  reader: string,
  ignored: Record<string, string>,
  sources: (side: string) => Record<string, string> = () => ({}),
) {
  const fixture = await reviewFixture(context, "base");
  const [head] = fixture.params.repositoryRoots;
  assert.ok(head);
  fixture.params.moduleResolution.packageRoots.unshift(head);
  const modules = path.join(head, "node_modules");
  await fs.unlink(modules);
  for (const name of ["vite", "react", "react-dom"])
    await link(path.resolve("node_modules", name), path.join(modules, name));
  await link(path.join(head, "packages/local"), `${modules}/lab-local`);
  await write(
    path.join(modules, "reader/package.json"),
    '{ "imports": { "#local": "lab-local" } }',
  );
  await write(path.join(modules, "reader/index.js"), reader);
  for (const [root, side] of [
    [head, "head"],
    [fixture.root, "base"],
  ] as const)
    for (const [file, text] of Object.entries({
      "packages/local/package.json":
        '{ "name": "lab-local", "main": "dist/index.js" }',
      [source]: 'exports.label = "source";',
      ...sources(side),
    }))
      await write(path.join(root, file), text);
  for (const [file, text] of Object.entries({
    ".gitignore": "node_modules\ndist\ngenerated\n",
    ...ignored,
  }))
    await write(path.join(head, file), text);
  await git(head, "init", "-q");
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage("value()", 'import { value } from "reader";'),
  );
  /** The body of the page, and the repository files of the bundle and of the render. */
  const show = async () => {
    const bundle = await fixture.compile();
    const { repositoryLoads = {} } = await fixture.sidecar.call<Definitions>(
      "describe",
      bundle,
    );
    const page = await fixture.render(bundle);
    return {
      body: /<body>(.*)<\/body>/.exec(page.html)?.[1],
      bundled: Object.values(repositoryLoads).flatMap(Object.keys),
      rendered: Object.keys(page.repositoryLoads ?? {}),
      inputs: bundle.compiled
        .vite!.envInputs!.filter(({ working }) => working)
        .map(({ name }) => name),
    };
  };
  return Object.assign(fixture, { head, show });
}

/** The name of a file of the working tree that a base loads. */
export function working(file: string) {
  return `node_modules/.mokly-roots/linked/0/${file}`;
}

/** The ignored build of the package. */
export const built = { [build]: 'exports.label = "build";' };
