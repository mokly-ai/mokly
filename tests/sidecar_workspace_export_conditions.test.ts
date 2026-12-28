import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleParams } from "../packages/mokly/src/generated/sidecar/BundleParams.js";
import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import { restore } from "../packages/mokly/src/sidecar/compiled.js";

import {
  link,
  moduleNames,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";
import { startSidecar } from "./helpers/sidecar.js";

const importEntry = 'import "workspace-local";';
const requireEntry = 'require("workspace-local");';

/** A linked workspace package that has the sources of its builds, but no build. */
async function unbuiltPackage(
  context: TestContext,
  exports: unknown,
  entry: string,
  extension = "ts",
): Promise<string> {
  const root = await nativeRoot(context);
  const pkg = path.join(root, "packages/local");
  await write(
    path.join(pkg, "package.json"),
    JSON.stringify({ name: "workspace-local", exports }),
  );
  for (const name of ["first", "second"])
    await write(
      path.join(pkg, `src/${name}.${extension}`),
      `module.exports = ${JSON.stringify(name)};`,
    );
  await write(path.join(root, "entry.mjs"), entry);
  await link(pkg, path.join(root, "node_modules/workspace-local"));
  return root;
}

test("a missing workspace build recovers the source of the active export target", async (context) => {
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const builds = { import: "./dist/first.js", require: "./dist/second.js" };
  const module = { module: "./dist/first.js", default: "./dist/second.js" };
  const cases: Array<
    [unknown, string, Partial<BundleParams["moduleResolution"]>, string]
  > = [
    [
      { types: "./src/second.ts", import: "./dist/first.js" },
      importEntry,
      {},
      "first",
    ],
    [builds, importEntry, {}, "first"],
    [builds, requireEntry, {}, "second"],
    [module, importEntry, {}, "first"],
    [module, importEntry, { conditions: [] }, "second"],
    [
      { custom: "./dist/first.js", default: "./dist/second.js" },
      importEntry,
      { conditions: ["custom"] },
      "first",
    ],
  ];
  for (const [exports, entry, resolution, source] of cases) {
    const root = await unbuiltPackage(context, exports, entry);
    const result = await sidecar.call<BundleResult>(
      "bundle",
      nativeParams(root, {}, resolution),
    );
    assert.deepEqual(
      moduleNames(result).sort(),
      ["entry.mjs", `packages/local/src/${source}.ts`],
      JSON.stringify([exports, entry, resolution]),
    );
    assert.equal(
      result.compiled.metadataInputs[`packages/local/dist/${source}.js`],
      null,
    );
  }
  await sidecar.call("shutdown");
});

test("a missing workspace build keeps the native error when the export is not eligible", async (context) => {
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  for (const [exports, entry] of [
    [{ import: "./dist/first.js" }, requireEntry],
    [{ browser: "./dist/first.js" }, importEntry],
    [{ node: null, default: "./dist/first.js" }, importEntry],
  ] as const) {
    const root = await unbuiltPackage(context, exports, entry);
    await assert.rejects(
      sidecar.call("bundle", nativeParams(root)),
      {
        code: "bundle-failed",
        message: /Could not resolve "workspace-local"/,
      },
      JSON.stringify([exports, entry]),
    );
  }
  await sidecar.call("shutdown");
});

test("a restored runtime require keeps Node's error when export targets select different sources", async (context) => {
  const root = await unbuiltPackage(
    context,
    { import: "./dist/first.cjs", require: "./dist/second.cjs" },
    'export const value = "Entry";',
    "cjs",
  );
  const params = nativeParams(root, {}, { resolveExtensions: [".cjs"] });
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const result = await sidecar.call<BundleResult>("bundle", params);
  const runtime = restore(params, result.compiled, result.modules).require;
  assert.throws(() => runtime("workspace-local"), { code: "MODULE_NOT_FOUND" });
  await sidecar.call("shutdown");
});
