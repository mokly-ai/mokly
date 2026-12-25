import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";
import { evaluate } from "../packages/mokly/src/sidecar/evaluate.js";

import {
  link,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";

type Files = Record<string, string>;

interface ExtendsCase {
  name: string;
  /** The files of the project. `$ROOT` is the real root of the fixture. */
  files: Files;
  /** The files that appear or change after the first compile. */
  change: Files;
  /** The link of the installed `fixture-config`, before and after the change. */
  store?: [string, string];
}

const config = "node_modules/fixture-config/";
const extending = (extension: string | string[]) =>
  JSON.stringify({ extends: extension });
const mapping = (...targets: string[]) =>
  JSON.stringify({
    compilerOptions: {
      paths: { fixture: targets.map((name) => `\${configDir}/src/${name}.js`) },
    },
  });
const manifest = (fields: object) =>
  JSON.stringify({ name: "fixture-config", ...fields });

const cases: ExtendsCase[] = [
  {
    name: "an earlier target of an inherited map appears",
    files: {
      "tsconfig.json": extending("fixture-config/base"),
      [config + "base.json"]: mapping("one/added", "old"),
    },
    change: { "src/one/added.js": "export const value='new';" },
  },
  {
    name: "a file shadows the folder that a local map selected",
    files: {
      "tsconfig.json": JSON.stringify({
        extends: "fixture-config/base",
        compilerOptions: { paths: { fixture: ["./src/ui"] } },
      }),
      [config + "base.json"]: '{"compilerOptions":{"strict":true}}',
      "src/ui/index.js": "export const value='old';",
    },
    change: { "src/ui.js": "export const value='new';" },
  },
  {
    name: "a file appears below an inherited baseUrl",
    files: {
      "tsconfig.json": JSON.stringify({
        extends: "fixture-config/base.json",
        compilerOptions: { paths: { other: ["./other.js"] } },
      }),
      [config + "base.json"]:
        '{"compilerOptions":{"baseUrl":"${configDir}/src"}}',
      "node_modules/fixture/index.js": "export const value='old';",
    },
    change: { "src/fixture.js": "export const value='new';" },
  },
  {
    name: "the base file changes",
    files: {
      "tsconfig.json": extending("fixture-config/base.json"),
      [config + "base.json"]: mapping("old"),
    },
    change: { [config + "base.json"]: mapping("new") },
  },
  {
    name: "an absolute base file changes",
    files: {
      "tsconfig.json": extending("$ROOT/shared/base"),
      "shared/base.json": mapping("old"),
    },
    change: { "shared/base.json": mapping("new") },
  },
  {
    name: "a base of the package base changes",
    files: {
      "tsconfig.json": extending(["fixture-config/base.json"]),
      [config + "base.json"]: extending("fixture-parent"),
      "node_modules/fixture-parent/tsconfig.json": mapping("old"),
    },
    change: { "node_modules/fixture-parent/tsconfig.json": mapping("new") },
  },
  {
    name: "an earlier file name appears in the package",
    files: {
      "tsconfig.json": extending("fixture-config/base"),
      [config + "base.json"]: mapping("old"),
    },
    change: { [config + "base/tsconfig.json"]: mapping("new") },
  },
  {
    name: "the manifest exports another file",
    files: {
      "tsconfig.json": extending("fixture-config/base"),
      [config + "package.json"]: manifest({
        exports: { "./base": { require: "./old.json" } },
      }),
      [config + "old.json"]: mapping("old"),
      [config + "new.json"]: mapping("new"),
    },
    change: {
      [config + "package.json"]: manifest({
        exports: { "./base": { require: "./new.json" } },
      }),
    },
  },
  {
    name: "the manifest names another tsconfig file",
    files: {
      "tsconfig.json": extending("fixture-config"),
      [config + "package.json"]: manifest({ tsconfig: "old.json" }),
      [config + "old.json"]: mapping("old"),
      [config + "new.json"]: mapping("new"),
    },
    change: { [config + "package.json"]: manifest({ tsconfig: "new.json" }) },
  },
  {
    name: "a nearer copy of the package appears",
    files: {
      "tsconfig.json": extending("./settings/base.json"),
      "settings/base.json": extending("fixture-config/base.json"),
      [config + "base.json"]: mapping("old"),
    },
    change: {
      "settings/node_modules/fixture-config/base.json": mapping("new"),
    },
  },
  {
    name: "the missing package appears",
    files: {
      "tsconfig.json": extending("fixture-config/base.json"),
      "node_modules/fixture/index.js": "export const value='old';",
    },
    change: { [config + "base.json"]: mapping("new") },
  },
  {
    name: "an upgrade moves the package link",
    files: {
      "tsconfig.json": extending("fixture-config/base.json"),
      "store/1/base.json": mapping("old"),
      "store/2/base.json": mapping("new"),
    },
    change: {},
    store: ["store/1", "store/2"],
  },
];

for (const { name, files, change, store } of cases)
  test(`package extends reuse ends when ${name}`, async (context) => {
    for (const capture of ["full", "serveEdit"] as const) {
      const root = await nativeRoot(context);
      const save = async (entries: Files) => {
        for (const [file, text] of Object.entries(entries))
          await write(
            path.join(root, file),
            text.replaceAll("$ROOT", root.replaceAll("\\", "/")),
          );
      };
      const installed = path.join(root, "node_modules/fixture-config");
      await save({
        "package.json": "{}",
        "entry.mjs": "export {value} from 'fixture';",
        "src/old.js": "export const value='old';",
        "src/new.js": "export const value='new';",
        ...files,
      });
      if (store) await link(path.join(root, store[0]), installed);
      const params = nativeParams(root);
      const compile = () =>
        bundle(params, build, undefined, undefined, capture);
      const value = ({ generation }: Awaited<ReturnType<typeof compile>>) =>
        evaluate(generation).entries["entry.mjs"]!.value;

      const first = await compile();
      assert.equal(value(first), "old", capture);
      const { complete, uncaptured } = first.result.compiled.reuseEvidence;
      assert.deepEqual(
        { complete, uncaptured },
        capture === "full"
          ? { complete: true, uncaptured: undefined }
          : { complete: false, uncaptured: "serveEdit" },
      );
      assert.equal(
        (await reuse([first.generation], params, capture))?.runtimeKey,
        first.generation.runtimeKey,
        `${capture} reuse without a change`,
      );

      if (store) {
        await fs.rm(installed, { recursive: true });
        await link(path.join(root, store[1]), installed);
      }
      await save(change);
      assert.equal(value(await compile()), "new", capture);
      assert.equal(
        (await reuse([first.generation], params, capture))?.runtimeKey,
        undefined,
        `${capture} reuse after the change`,
      );
    }
  });

test("two possible package bases keep captured reuse and drop the edit marker", async (context) => {
  const root = await nativeRoot(context);
  const files = {
    "package.json": "{}",
    "entry.mjs": "export {value} from 'fixture';",
    "src/old.js": "export const value='old';",
    "tsconfig.json": extending("fixture-config/base"),
    [config + "package.json"]: manifest({
      exports: { "./base": { import: "./new.json", require: "./old.json" } },
    }),
    [config + "old.json"]: mapping("old"),
    [config + "new.json"]: mapping("one/added"),
  };
  for (const [file, text] of Object.entries(files))
    await write(path.join(root, file), text);
  const params = nativeParams(root);
  const captured = await bundle(params, build);
  assert.equal(
    evaluate(captured.generation).entries["entry.mjs"]!.value,
    "old",
  );
  assert.equal(
    (await reuse([captured.generation], params))?.runtimeKey,
    captured.generation.runtimeKey,
  );
  const edit = await bundle(params, build, undefined, undefined, "serveEdit");
  assert.equal(edit.result.compiled.reuseEvidence.uncaptured, undefined);
  await write(
    path.join(root, "src/one/added.js"),
    "export const value='added';",
  );
  assert.equal(await reuse([captured.generation], params), undefined);
});

test("a package base of a PnP registry gives incomplete evidence and keeps the edit marker", async (context) => {
  const root = await nativeRoot(context);
  const dependencies = [["fixture-config", "npm:1"]];
  const registry = {
    enableTopLevelFallback: false,
    packageRegistryData: [
      [
        null,
        [[null, { packageLocation: "./", packageDependencies: dependencies }]],
      ],
      [
        "fixture-config",
        [
          [
            "npm:1",
            { packageLocation: "./store/config/", packageDependencies: [] },
          ],
        ],
      ],
    ],
  };
  const files = {
    "package.json": "{}",
    ".pnp.data.json": JSON.stringify(registry),
    "entry.mjs": "export {value} from 'fixture';",
    "src/old.js": "export const value='installed';",
    "src/new.js": "export const value='registry';",
    "tsconfig.json": extending("fixture-config/base"),
    [config + "base.json"]: mapping("old"),
    "store/config/base.json": mapping("new"),
  };
  for (const [file, text] of Object.entries(files))
    await write(path.join(root, file), text);
  const params = nativeParams(root);
  const captured = await bundle(params, build);
  assert.equal(
    evaluate(captured.generation).entries["entry.mjs"]!.value,
    "registry",
  );
  assert.equal(captured.result.compiled.reuseEvidence.complete, false);
  const edit = await bundle(params, build, undefined, undefined, "serveEdit");
  assert.equal(edit.result.compiled.reuseEvidence.uncaptured, "serveEdit");
});
