import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import {
  build,
  built,
  load,
  source,
  viteBase as base,
  working,
} from "./fixtures/vite_base_builds.js";
import { reviewPage } from "./fixtures/vite_review.js";
import { write } from "./helpers/native_resolution.js";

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
