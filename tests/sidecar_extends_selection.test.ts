import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import {
  assertReuseEnds,
  compiledValue,
  compileProject,
  config,
  extending,
  manifest,
  mapping,
  reused,
  save,
  saveProject,
} from "./helpers/extends_project.js";
import type { ExtendsCase } from "./helpers/extends_project.js";
import { matureMetadata } from "./helpers/mature_metadata.js";
import { nativeParams, nativeRoot } from "./helpers/native_resolution.js";

const installed = {
  "node_modules/fixture/index.js": "export const value='old';",
};
const baseUrl = (folder: string) =>
  JSON.stringify({ compilerOptions: { baseUrl: `\${configDir}/${folder}` } });
/** A local map whose target does not exist yet, below the base of the package. */
const localMap = (extension: string) =>
  JSON.stringify({
    extends: extension,
    compilerOptions: { paths: { fixture: ["./lib/fixture.js"] } },
  });
const appears = { "lib/fixture.js": "export const value='new';" };
const twoTargets = manifest({
  exports: { "./base": { import: "./first.json", require: "./second.json" } },
});

const cases: ExtendsCase[] = [
  {
    name: "the base that the tsconfig field names changes",
    files: {
      "tsconfig.json": extending("fixture-config"),
      [config + "package.json"]: manifest({ tsconfig: "old.json" }),
      [config + "old.json"]: mapping("old"),
    },
    change: { [config + "old.json"]: mapping("new") },
  },
  {
    name: "the exported base changes",
    files: {
      "tsconfig.json": extending("fixture-config/base"),
      [config + "package.json"]: manifest({
        exports: { "./base": { require: "./old.json" } },
      }),
      [config + "old.json"]: mapping("old"),
    },
    change: { [config + "old.json"]: mapping("new") },
  },
  {
    name: "a package value ends with a slash and its base changes",
    files: {
      "tsconfig.json": extending("fixture-config/"),
      "node_modules/fixture-config.json": mapping("old"),
    },
    change: { "node_modules/fixture-config.json": mapping("new") },
  },
  {
    name: "a local target appears and esbuild skips the only exported base",
    files: {
      "tsconfig.json": localMap("fixture-config/base"),
      "lib/keep.txt": "",
      "other/keep.txt": "",
      [config + "package.json"]: manifest({
        exports: { "./base": { import: "./esm.json" } },
      }),
      [config + "esm.json"]: baseUrl("other"),
      ...installed,
    },
    change: appears,
  },
  {
    name: "a local target appears and the tsconfig field names no file",
    files: {
      "tsconfig.json": localMap("fixture-config"),
      "lib/keep.txt": "",
      "other/keep.txt": "",
      [config + "package.json"]: manifest({ tsconfig: "missing.json" }),
      [config + "tsconfig.json"]: baseUrl("other"),
      ...installed,
    },
    change: appears,
  },
  {
    name: "a target of the second possible base appears",
    files: {
      "tsconfig.json": extending("fixture-config/base"),
      "src/two/keep.txt": "",
      [config + "package.json"]: twoTargets,
      [config + "first.json"]: mapping("old"),
      [config + "second.json"]: mapping("two/added", "old"),
    },
    change: { "src/two/added.js": "export const value='new';" },
  },
  {
    name: "a file appears below the baseUrl of the second possible base",
    files: {
      "tsconfig.json": extending("fixture-config/base"),
      "lib/keep.txt": "",
      [config + "package.json"]: twoTargets,
      [config + "first.json"]: mapping("old"),
      [config + "second.json"]: baseUrl("lib"),
      ...installed,
    },
    change: appears,
  },
  {
    name: "a target of the parent folder configuration appears",
    files: {
      "entry.mjs": "export {value} from './sub/index.mjs';",
      "sub/index.mjs": "export {value} from 'fixture';",
      "sub/tsconfig.json": extending(".."),
      "tsconfig.json": JSON.stringify({
        compilerOptions: {
          paths: { fixture: ["./src/one/added.js", "./src/old.js"] },
        },
      }),
      "src/one/keep.txt": "",
    },
    change: { "src/one/added.js": "export const value='new';" },
    modes: ["full"],
  },
];

for (const fixture of cases)
  test(`extends reuse ends when ${fixture.name}`, (context) =>
    assertReuseEnds(context, fixture));

for (const [name, files] of Object.entries({
  "an extends value": { "tsconfig.json": extending("$ROOT/src/../base.json") },
  "a tsconfig field": {
    "tsconfig.json": extending("fixture-config"),
    [config + "package.json"]: manifest({ tsconfig: "$ROOT/src/../base.json" }),
  },
}))
  test(`a parent segment in ${name} with an absolute path gives incomplete evidence`, async (context) => {
    const root = await nativeRoot(context);
    await saveProject(root, { ...files, "base.json": mapping("old") });
    const compiled = await compileProject(nativeParams(root), "full");
    assert.equal(compiledValue(compiled), "old");
    assert.equal(compiled.result.compiled.reuseEvidence.complete, false);
  });

test("a base edit after the last esbuild call ends the edit reuse", async (context) => {
  const root = await nativeRoot(context);
  await saveProject(root, {
    "tsconfig.json": extending("fixture-config/base.json"),
    [config + "base.json"]: mapping("old"),
  });
  const params = nativeParams(root);
  let calls = 0;
  const compile = (async (options) => {
    const result = await build(options);
    if (++calls === 2)
      await save(root, { [config + "base.json"]: mapping("new") });
    return result;
  }) as typeof build;
  const first = await compileProject(params, "serveEdit", compile);
  assert.equal(calls, 2);
  assert.equal(compiledValue(first), "old");
  assert.equal(await reused(first, params, "serveEdit"), false);
});

const old = mapping("../../src/old");
const newer = mapping("../../src/new", "../../src/old");
for (const [name, before, after] of [
  ["changes", old, newer],
  ["appears", undefined, newer],
  ["disappears", old, undefined],
] as const)
  test(`a nested chain drops the edit marker when its base ${name} during the compile`, async (context) => {
    const young = new Set<string>();
    matureMetadata(context, new Set(), young);
    for (const raced of [false, true]) {
      const root = await nativeRoot(context);
      const folder = "sub/node_modules/fixture-config";
      const base = path.join(root, folder, "base.json");
      const place = (text: string | undefined) =>
        text === undefined
          ? fs.rm(base, { force: true })
          : save(root, { [folder + "/base.json"]: text });
      await saveProject(root, {
        "entry.mjs": "export {value} from './sub/index.mjs';",
        "sub/index.mjs": "export {value} from 'fixture';",
        "sub/tsconfig.json": extending("fixture-config/base.json"),
        ...installed,
      });
      await place(before);
      const params = nativeParams(root);
      let calls = 0;
      const compile = (async (options) => {
        const result = await build(options);
        if (++calls === 2 && raced) {
          await place(after);
          young.add(base).add(path.dirname(base));
        }
        return result;
      }) as typeof build;
      const first = await compileProject(params, "serveEdit", compile);
      assert.equal(calls, 2);
      assert.equal(compiledValue(first), "old");
      assert.equal(
        first.result.compiled.reuseEvidence.uncaptured,
        raced ? undefined : "serveEdit",
      );
      if (!raced) {
        assert.equal(await reused(first, params, "serveEdit"), true);
        await place(after);
      }
      assert.equal(await reused(first, params, "serveEdit"), false);
    }
  });

test("a PnP file of the configuration directory makes a package base outside it unreadable", async (context) => {
  const root = await nativeRoot(context);
  const registry = {
    enableTopLevelFallback: false,
    packageRegistryData: [
      [null, [[null, { packageLocation: "./", packageDependencies: [] }]]],
    ],
  };
  await saveProject(root, {
    "entry.mjs": "export {value} from './lib/index.mjs';",
    "lib/index.mjs": "export {value} from './value.mjs';",
    "lib/value.mjs": "export const value='old';",
    "lib/tsconfig.json": extending("fixture-config/base"),
    [config + "base.json"]: mapping("old"),
    "app/package.json": "{}",
    "app/.pnp.data.json": JSON.stringify(registry),
  });
  const params = nativeParams(root, { configurationDirectory: "app" });
  const captured = await compileProject(params, "full");
  assert.equal(compiledValue(captured), "old");
  assert.equal(captured.result.compiled.reuseEvidence.complete, false);
});
