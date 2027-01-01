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
  link,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";
import { startSidecar } from "./helpers/sidecar.js";

/** The recorded `package.json` of one package in each `node_modules` folder. */
function manifests({ compiled }: BundleResult, name: string) {
  const end = `node_modules/${name}/package.json`;
  return Object.entries(compiled.metadataInputs)
    .filter(([file]) => file.endsWith(end))
    .map(([file, digest]) => [file, digest === null ? "absent" : "present"])
    .sort();
}

test("a bundle records the nearer places of its imports", async (context) => {
  const root = await nativeRoot(context);
  for (const name of ["shared", "@scope/shared"]) {
    const folder = path.join(root, "middle/node_modules", name);
    await write(path.join(folder, "package.json"), JSON.stringify({ name }));
    await write(path.join(folder, "index.js"), "module.exports = 1;");
  }
  await write(
    path.join(root, "middle/near/entry.mjs"),
    'import "@scope/shared"; export { default } from "shared";',
  );
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const result = await sidecar.call<BundleResult>("bundle", {
    ...nativeParams(root),
    entryFiles: ["middle/near/entry.mjs"],
  });
  for (const name of ["shared", "@scope/shared"])
    assert.deepEqual(manifests(result, name), [
      [`middle/near/node_modules/${name}/package.json`, "absent"],
      [`middle/node_modules/${name}/package.json`, "present"],
    ]);
  await sidecar.call("shutdown");
});

testViteVersions(
  "a Vite bundle records the nearer places of a package file that it compiles",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await fixture.installed("src", "themed", "teal");
    await fixture.write("src/near/style.ts", 'import "themed/theme";');
    const nearer = [
      ["src/near/node_modules/themed/package.json", "absent"],
      ["src/node_modules/themed/package.json", "present"],
    ];
    for (const page of ['"first"', '"kept import"']) {
      await fixture.write(
        "src/review.mockup.ts",
        reviewPage(page, 'import "./near/style";'),
      );
      // Each lookup also records the package root of the installation.
      const recorded = manifests(await fixture.compile(), "themed").filter(
        ([file]) => file!.startsWith("src/"),
      );
      assert.deepEqual(recorded, nearer, page);
    }
    await fixture.sidecar.call("shutdown");
  },
);

test("a nearer manifest that is no file fails no bundle", async (context) => {
  const root = await nativeRoot(context);
  const far = path.join(root, "node_modules/shared");
  await write(path.join(far, "package.json"), '{"name":"shared"}');
  await write(path.join(far, "index.js"), "module.exports = 1;");
  await write(path.join(root, "near/entry.mjs"), 'export * from "shared";');
  await fs.mkdir(path.join(root, "near/node_modules/shared/package.json"), {
    recursive: true,
  });
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const result = await sidecar.call<BundleResult>("bundle", {
    ...nativeParams(root),
    entryFiles: ["near/entry.mjs"],
  });
  assert.deepEqual(manifests(result, "shared"), [
    ["near/node_modules/shared/package.json", "absent"],
    ["node_modules/shared/package.json", "present"],
  ]);
  await sidecar.call("shutdown");
});

test("a bundle records each absent file of a nearer copy that it passes", async (context) => {
  const root = await nativeRoot(context);
  const near = path.join(root, "near/node_modules");
  const far = path.join(root, "node_modules");
  for (const [name, manifest] of [
    ["main", { main: "./dist/main.js" }],
    ["plain", {}],
    ["blocked", { exports: null }],
    ["linked", {}],
    ["complete", {}],
  ] as const)
    for (const folder of [near, far])
      await write(
        path.join(folder, name, "package.json"),
        JSON.stringify({ name, ...manifest }),
      );
  for (const file of [
    "main/dist/main.js",
    "plain/index.js",
    "blocked/part.js",
    "complete/part.js",
  ])
    await write(path.join(far, file), "module.exports = 1;");
  await write(path.join(near, "complete/part.js"), "module.exports = 1;");
  // The file of the farther copy is a link into the nearer copy.
  await write(path.join(near, "linked/other.js"), "module.exports = 1;");
  await link(
    path.join(near, "linked/other.js"),
    path.join(far, "linked/part.js"),
    "file",
  );
  await write(
    path.join(root, "near/entry.mjs"),
    ["main", "plain", "blocked/part.js", "linked/part", "complete/part"]
      .map((name) => `import ${JSON.stringify(name)};`)
      .join("\n"),
  );
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const { compiled } = await sidecar.call<BundleResult>("bundle", {
    ...nativeParams(root),
    entryFiles: ["near/entry.mjs"],
  });
  const input = (file: string) => compiled.metadataInputs[file];
  for (const file of [
    "main/dist/main.js",
    "plain/index.js",
    "blocked/part.js",
    "linked/part.js",
  ]) {
    assert.equal(input(`near/node_modules/${file}`), null, file);
    assert.equal(input(`node_modules/${file}`), undefined, file);
  }
  // The copy that supplied the import records only the files before its own.
  assert.equal(input("near/node_modules/complete/part"), null);
  assert.equal(input("near/node_modules/complete/part.ts"), undefined);
  await sidecar.call("shutdown");
});

test("a bundle reports a file that a passed copy gets after the lookup as absent", async (context) => {
  const root = await nativeRoot(context);
  const part = path.join(root, "near/node_modules/shared/dist/part.js");
  for (const folder of ["near/node_modules/shared", "node_modules/shared"])
    await write(path.join(root, folder, "package.json"), '{"name":"shared"}');
  await write(
    path.join(root, "node_modules/shared/dist/part.js"),
    "module.exports = 1;",
  );
  await write(path.join(root, "staged/part.js"), "module.exports = 2;");
  await write(path.join(root, "near/entry.mjs"), 'import "shared/dist/part";');
  const params = nativeParams(root, { entryFiles: ["near/entry.mjs"] });
  const install: typeof build = async (options) => {
    const result = await build(options);
    await fs.rename(path.join(root, "staged"), path.dirname(part));
    return result;
  };
  const place = "near/node_modules/shared/dist/part.js";
  const during = await bundleWith(params, install, unmeasured, {
    mode: "full",
  });
  assert.equal(during.result.compiled.metadataInputs[place], null);
  const after = await bundleWith(params, build, unmeasured, { mode: "full" });
  assert.equal(after.result.compiled.metadataInputs[place], undefined);
  assert.ok(after.result.modules.some(({ path }) => path === place));
});
