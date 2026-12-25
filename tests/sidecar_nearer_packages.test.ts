import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { testViteVersions } from "./fixtures/vite/support.js";
import { lookupFixture } from "./fixtures/vite_lookups.js";
import { reviewPage } from "./fixtures/vite_review.js";
import {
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
