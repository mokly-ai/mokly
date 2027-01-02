import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { Definitions } from "../packages/mokly/src/generated/sidecar/Definitions.js";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { link, write } from "./helpers/native_resolution.js";
import { git } from "./helpers/static_changes.js";

const build = "packages/local/dist/index.js";
const source = "packages/local/source/index.js";
const load = 'require("lab-local").label';

/**
 * A base with a page that shows the `value` of the installed package `reader`. Both sides have the
 * files of `sources`, and Git ignores the files of `ignored` in the working tree.
 */
async function base(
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
function working(file: string) {
  return `node_modules/.mokly-roots/linked/0/${file}`;
}

const built = { [build]: 'exports.label = "build";' };
const proof = [build, "packages/local/package.json", source];

for (const [time, reader] of [
  ["bundled", `const label = ${load}; exports.value = () => label;`],
  ["rendered", `exports.value = () => ${load};`],
] as const)
  test(`a Vite base loads the ignored build of an unchanged package and names its proof when it is ${time}`, async (context) => {
    const fixture = await base(context, reader, built);
    const shown = await fixture.show();
    await fixture.sidecar.call("shutdown");
    assert.equal(shown.body, "build");
    for (const file of [...proof, ".gitignore"])
      assert.ok(shown[time].includes(working(file)), file);
  });

test("the Vite setup of a base loads the ignored build of an unchanged package, and each file that decides is an input", async (context) => {
  const fixture = await base(context, `exports.value = () => ${load};`, built);
  await fixture.write(
    "vite.config.mjs",
    `import { value } from "reader";
     export default { define: { SETUP: JSON.stringify(value()) } };`,
  );
  await fixture.write("src/review.mockup.ts", reviewPage("SETUP"));
  const { body, inputs } = await fixture.show();
  await fixture.sidecar.call("shutdown");
  assert.equal(body, "build");
  // An absent ignore file decides too.
  for (const file of [...proof, ".gitignore", "packages/.gitignore"])
    assert.ok(inputs.includes(working(file)), file);
});

test("a Vite base loads each other file that Git ignores from the working tree", async (context) => {
  const fixture = await base(
    context,
    `const theme = require("../../generated/theme.cjs");
     const { label } = require("../../packages/local/source/index.js");
     exports.value = () => [theme, label].join("-");`,
    {
      "generated/theme.cjs": 'module.exports = require("./color.cjs");',
      "generated/color.cjs": 'module.exports = "navy";',
      "packages/local/generated/part.js": 'module.exports = "part";',
    },
    (side) => ({
      [source]: `exports.label = "${side}-" + require("../generated/part");`,
    }),
  );
  const { body, bundled } = await fixture.show();
  await fixture.sidecar.call("shutdown");
  assert.equal(body, "navy-base-part");
  for (const file of [
    "generated/theme.cjs",
    "packages/local/generated/part.js",
  ])
    assert.ok(bundled.includes(working(file)), file);
});

test("a Vite base loads the source of a changed package, and names a package without one", async (context) => {
  const reader = `exports.value = () => ${load};`;
  const kept = await base(context, reader, built, (side) => ({
    "packages/local/src/index.js": `exports.label = "${side} source";`,
  }));
  assert.equal((await kept.show()).body, "base source");
  await kept.sidecar.call("shutdown");

  const lost = await base(context, reader, built, (side) => ({
    [source]: `exports.label = "${side}";`,
  }));
  await assert.rejects(lost.show(), {
    code: "bundle-failed",
    message: `src/review.mockup.ts export page: module ${build} has no build in this side and no source that Node can load, and ${source} of its package lab-local differs; set moduleResolution.sourcePackages for lab-local, or give the package a source that Node can load`,
  });
  await lost.sidecar.call("shutdown");
});

for (const [way, reader, manifest] of [
  ["a name of its own manifest", 'require("#local").label'],
  ["a build with a manifest", load, '{ "name": "lab-local" }'],
  [
    "a path that it reads",
    '/"(.*)"/.exec(require("node:fs").readFileSync(require.resolve("lab-local"), "utf8"))[1]',
  ],
] as const)
  test(`an installed package gets the build of an unchanged package alone through ${way}`, async (context) => {
    const side = async (changes: boolean) => {
      const fixture = await base(
        context,
        `exports.value = () => ${reader};`,
        {
          ...built,
          ...(manifest && { "packages/local/dist/package.json": manifest }),
        },
        (side) => ({ [source]: changes ? side : "equal" }),
      );
      const result = await fixture.show().then(
        ({ body }) => body,
        (error: Error) => error.message,
      );
      await fixture.sidecar.call("shutdown");
      return result;
    };
    assert.equal(await side(false), "build");
    assert.match((await side(true))!, /sourcePackages for lab-local/u);
  });

test("the manifest of the base selects the file of a package that the Vite setup loads", async (context) => {
  const fixture = await base(
    context,
    `const { label } = require("lab-local"); exports.value = () => label;`,
    {},
    (side) => ({
      "packages/local/package.json": JSON.stringify({
        name: "lab-local",
        exports: side === "base" ? "./old.js" : "./new.js",
      }),
      "packages/local/old.js": `exports.label = "${side} old";`,
      "packages/local/new.js": `exports.label = "${side} new";`,
    }),
  );
  await fixture.write(
    "vite.config.mjs",
    `import { value } from "reader";
     export default { define: { SETUP: JSON.stringify(value()) } };`,
  );
  await fixture.write("src/review.mockup.ts", reviewPage("SETUP"));
  const { body } = await fixture.show();
  await fixture.sidecar.call("shutdown");
  assert.equal(body, "base old");
});

test("a base without a changed package gives the files that decided this, and only its own failure is one of the base", async (context) => {
  const fixture = await base(
    context,
    `let label;
     try { label = ${load}; } catch (error) { label = error.code; }
     exports.value = (fails) => { if (fails) throw new Error("fails"); return label; };`,
    built,
    (side) => ({ [source]: side }),
  );
  await write(
    path.join(fixture.head, "node_modules/other/index.js"),
    'exports.fail = () => { throw new Error("fails"); };',
  );
  const files = ["review", "broken", "other"].map(
    (name) => `src/${name}.mockup.ts`,
  );
  const [, broken, other] = files as [string, string, string];
  fixture.params.entryFiles = files;
  await fixture.write(
    broken,
    reviewPage("value(true)", 'import { value } from "reader";'),
  );
  await fixture.write(
    other,
    reviewPage("fail()", 'import { fail } from "other";'),
  );
  const { body, bundled } = await fixture.show();
  assert.equal(body, "MODULE_NOT_FOUND");
  for (const file of [build, source, ".gitignore"])
    assert.ok(bundled.includes(working(file)), file);
  const bundle = await fixture.compile();
  for (const [file, code] of [
    [broken, "bundle-failed"],
    [other, "render-failed"],
  ] as const)
    await assert.rejects(fixture.render(bundle, file), { code });
  await fixture.sidecar.call("shutdown");
});

test("a Vite base needs a file that Git does not ignore in its own commit", async (context) => {
  const fixture = await base(
    context,
    'exports.value = require("../../tools/new.cjs");',
    { "tools/new.cjs": 'module.exports = () => "head";' },
  );
  await assert.rejects(fixture.show(), {
    message:
      "node_modules/reader/index.js: module tools/new.cjs has no source in this side",
  });
  await fixture.sidecar.call("shutdown");
});

test("a Vite process answers no later request from an old state of the working tree", async (context) => {
  const fixture = await base(context, `exports.value = () => ${load};`, built);
  const edit = (file: string, text: string) =>
    write(path.join(fixture.head, file), text);
  const fresh = async () => {
    await assert.rejects(fixture.show(), { code: "fresh-worker-required" });
    await fixture.replaceWorker();
  };
  const show = async () => (await fixture.show()).body;
  const first = 'exports.label = "source";';
  assert.equal(await show(), "build");
  assert.equal(await show(), "build");

  await edit(build, 'exports.label = "second";');
  await fresh();
  assert.equal(await show(), "second");

  await edit(source, "changed");
  await fresh();
  await assert.rejects(show(), { message: /sourcePackages for lab-local/ });

  await edit(source, first);
  await fresh();
  assert.equal(await show(), "second");

  await edit(".gitignore", "node_modules\n");
  await fresh();
  await assert.rejects(show(), { message: /has no source in this side/ });
  await fixture.sidecar.call("shutdown");
});
