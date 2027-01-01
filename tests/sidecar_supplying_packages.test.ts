import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import { bundleWith } from "../packages/mokly/src/sidecar/bundle.js";
import { unmeasured } from "../packages/mokly/src/sidecar/measurements.js";

import { testViteVersions } from "./fixtures/vite/support.js";
import { lookupFixture } from "./fixtures/vite_lookups.js";
import { reviewPage } from "./fixtures/vite_review.js";
import {
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";
import { startSidecar } from "./helpers/sidecar.js";

/** Packages of one copy: the manifest, the import, its file, and a better absent file. */
const packages = {
  folder: [{}, "folder/dir", "dir/index.js", "dir.js"],
  main: [{ main: "lib" }, "main", "lib/index.js", "lib.js"],
  mapped: [
    { exports: { "./sub/": "./src/" } },
    "mapped/sub/dir",
    "src/dir/index.js",
    "src/dir.js",
  ],
} as const;

const imports = Object.values(packages)
  .map(([, specifier]) => `import ${JSON.stringify(specifier)};`)
  .join("\n");

async function install(modules: string) {
  for (const [name, [manifest, , file]] of Object.entries(packages)) {
    const text = JSON.stringify({ name, ...manifest });
    await write(path.join(modules, name, "package.json"), text);
    await write(path.join(modules, name, file), "module.exports = 1;");
  }
}

function assertBetterFiles(
  { compiled }: Pick<BundleResult, "compiled">,
  modules: string,
) {
  for (const [name, [, , file, better]] of Object.entries(packages)) {
    const input = (at: string) =>
      compiled.metadataInputs[`${modules}/${name}/${at}`];
    assert.equal(input(better), null, name);
    assert.equal(input(`${file}.js`), undefined, name);
  }
}

test("a bundle records each absent file that wins in the package that supplied an import", async (context) => {
  const root = await nativeRoot(context);
  await install(path.join(root, "node_modules"));
  await write(path.join(root, "node_modules/broken/index.js"), "");
  await write(
    path.join(root, "node_modules/broken/package.json"),
    '{"name":"broken","main":"lib/a.js"}',
  );
  await write(path.join(root, "entry.mjs"), `${imports} import "broken";`);
  await write(
    path.join(root, "own/package.json"),
    '{"name":"own","exports":{"./sub/":"./src/"}}',
  );
  await write(path.join(root, "own/src/dir/index.js"), "module.exports = 1;");
  await write(path.join(root, "own/entry.mjs"), 'import "own/sub/dir";');
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const result = await sidecar.call<BundleResult>("bundle", {
    ...nativeParams(root),
    entryFiles: ["entry.mjs", "own/entry.mjs"],
  });
  assertBetterFiles(result, "node_modules");
  for (const better of ["node_modules/broken/lib/a.js", "own/src/dir.js"])
    assert.equal(result.compiled.metadataInputs[better], null, better);
  await sidecar.call("shutdown");
});

test("a bundle reports a better file that lands after the lookup as absent", async (context) => {
  const root = await nativeRoot(context);
  await install(path.join(root, "node_modules"));
  await write(path.join(root, "entry.mjs"), 'import "folder/dir";');
  const params = nativeParams(root);
  const better = "node_modules/folder/dir.js";
  const landing: typeof build = async (options) => {
    const result = await build(options);
    await write(path.join(root, better), "module.exports = 2;");
    return result;
  };
  const mode = { mode: "full" } as const;
  const during = await bundleWith(params, landing, unmeasured, mode);
  assert.equal(during.result.compiled.metadataInputs[better], null);
  const after = await bundleWith(params, build, unmeasured, mode);
  assert.equal(after.result.compiled.metadataInputs[better], undefined);
  assert.ok(after.result.modules.some((module) => module.path === better));
});

testViteVersions(
  "a Vite request records each absent file that wins in the package that supplied an import",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    const modules = "src/node_modules";
    await install(path.join(fixture.root, modules));
    await fixture.write("src/review.mockup.ts", reviewPage('"page"', imports));
    assertBetterFiles(await fixture.compile(), modules);
    for (const [file, text] of [
      ["node_modules/skins/package.json", '{"exports":{"./skin":"./skin"}}'],
      ["node_modules/skins/skin.css", ".skin { color: teal }"],
      ["node_modules/tokens/package.json", "{}"],
      ["node_modules/tokens/_part.scss", ".part { color: teal }"],
      ["skin.css", '@import "skins/skin";'],
      ["part.scss", '@use "tokens/part";'],
    ] as const)
      await fixture.write(`src/${file}`, text);
    for (const [stylesheet, better] of [
      ["src/skin.css", "skins/skin"],
      ["src/part.scss", "tokens/part.scss"],
    ] as const) {
      const { text, metadataInputs } = await fixture.transform(stylesheet);
      assert.match(text, /color: teal/u);
      assert.equal(metadataInputs[`${modules}/${better}`], null, better);
    }
    await fs.writeFile(
      path.join(fixture.root, modules, "skins/skin"),
      ".skin { color: navy }",
    );
    const { text } = await fixture.transform("src/skin.css");
    assert.match(text, /color: navy/u);
    await fixture.sidecar.call("shutdown");
  },
);
