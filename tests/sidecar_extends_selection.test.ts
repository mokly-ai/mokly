import assert from "node:assert/strict";
import test from "node:test";

import {
  assertReuseEnds,
  compiledValue,
  compileProject,
  config,
  extending,
  manifest,
  mapping,
  saveProject,
} from "./helpers/extends_project.js";
import type { ExtendsCase } from "./helpers/extends_project.js";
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

const exported = (target: string) =>
  manifest({ exports: { "./base": target } });
for (const [name, extension, files] of [
  ["a parent segment in an absolute path", "$ROOT/src/../base.json", {}],
  [
    "a parent segment in an absolute tsconfig field",
    "fixture-config",
    {
      [config + "package.json"]: manifest({
        tsconfig: "$ROOT/src/../base.json",
      }),
    },
  ],
  [
    "an escape in a package value",
    "fixture-config/my%20base.json",
    { [config + "my%20base.json"]: mapping("old") },
  ],
  [
    "an escape in an exports target",
    "fixture-config/base",
    {
      [config + "package.json"]: exported("./my%20base.json"),
      [config + "my base.json"]: mapping("old"),
    },
  ],
  [
    "an invalid package name",
    ".hidden/base.json",
    { "node_modules/.hidden/base.json": mapping("old") },
  ],
] as const)
  test(`${name} gives incomplete evidence`, async (context) => {
    const root = await nativeRoot(context);
    await saveProject(root, {
      "tsconfig.json": extending(extension),
      "base.json": mapping("old"),
      ...files,
    });
    const compiled = await compileProject(nativeParams(root), "full");
    assert.equal(compiledValue(compiled), "old");
    assert.equal(compiled.result.compiled.reuseEvidence.complete, false);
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
