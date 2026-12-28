import assert from "node:assert/strict";
import sync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";

import {
  link,
  moduleNames,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";

for (const capture of ["serveEdit", "full"] as const) {
  test(`a ${capture} bundle stops reusing a workspace layout miss after an inherited edit`, async (context) => {
    const root = await nativeRoot(context);
    const pkg = path.join(root, "packages/widget");
    const layout = path.join(pkg, "layout.json");
    const folders = (outDir: string) =>
      JSON.stringify({ compilerOptions: { rootDir: "./src", outDir } });
    await write(path.join(root, "entry.mjs"), 'export {value} from "widget";');
    await write(
      path.join(pkg, "package.json"),
      '{"name":"widget","exports":"./compiled/value.js"}',
    );
    await write(path.join(pkg, "tsconfig.json"), '{"extends":"./layout.json"}');
    await write(layout, folders("./other"));
    await write(
      path.join(pkg, "compiled/value.js"),
      'export const value = "Built";',
    );
    await write(
      path.join(pkg, "src/value.ts"),
      'export const value = "Source";',
    );
    await link(pkg, path.join(root, "node_modules/widget"));

    const params = nativeParams(root);
    const compile = () => bundle(params, build, undefined, undefined, capture);
    const first = await compile();
    assert.deepEqual(moduleNames(first.result).sort(), [
      "entry.mjs",
      "packages/widget/compiled/value.js",
    ]);
    const reused = () => reuse([first.generation], params, capture);
    assert.equal(
      (await reused())?.runtimeKey,
      first.result.compiled.runtimeKey,
    );

    await write(layout, folders("./compiled"));
    assert.equal((await reused())?.runtimeKey, undefined);
    assert.equal(
      first.result.compiled.reuseEvidence.inputs[layout]?.kind,
      "file",
    );
    assert.equal(
      Object.hasOwn(
        first.result.compiled.metadataInputs,
        "packages/widget/layout.json",
      ),
      false,
    );
    assert.deepEqual(moduleNames((await compile()).result).sort(), [
      "entry.mjs",
      "packages/widget/src/value.ts",
    ]);
  });
}

const shared = "node_modules/@acme/layout";
const folders = (outDir: string) =>
  JSON.stringify({
    compilerOptions: {
      rootDir: "${configDir}/source",
      outDir: "${configDir}/" + outDir,
    },
  });
for (const capture of ["serveEdit", "full"] as const)
  for (const [change, file, text] of [
    [
      "the installed base file changes",
      `${shared}/layout.json`,
      folders("compiled"),
    ],
    [
      "the package names another base file",
      `${shared}/package.json`,
      '{"tsconfig":"./other.json"}',
    ],
    [
      "a nearer copy of the package appears",
      `packages/widget/${shared}/tsconfig.json`,
      folders("compiled"),
    ],
  ] as const)
    test(`a ${capture} bundle stops reusing a shared workspace layout when ${change}`, async (context) => {
      const root = await nativeRoot(context);
      const pkg = path.join(root, "packages/widget");
      for (const [name, contents] of [
        ["entry.mjs", 'export {value} from "widget";'],
        [
          "packages/widget/package.json",
          '{"name":"widget","exports":"./compiled/value.js"}',
        ],
        ["packages/widget/tsconfig.json", '{"extends":"@acme/layout"}'],
        ["packages/widget/compiled/value.js", 'export const value = "Built";'],
        ["packages/widget/source/value.ts", 'export const value = "Source";'],
        [`${shared}/package.json`, '{"tsconfig":"./layout.json"}'],
        [`${shared}/layout.json`, folders("other")],
        [`${shared}/other.json`, folders("compiled")],
      ] as const)
        await write(path.join(root, name), contents);
      await link(pkg, path.join(root, "node_modules/widget"));

      const params = nativeParams(root, {}, { dependencyRoot: root });
      const compile = () =>
        bundle(params, build, undefined, undefined, capture);
      const first = await compile();
      assert.deepEqual(moduleNames(first.result).sort(), [
        "entry.mjs",
        "packages/widget/compiled/value.js",
      ]);
      const reused = () => reuse([first.generation], params, capture);
      assert.equal(
        (await reused())?.runtimeKey,
        first.result.compiled.runtimeKey,
      );

      await write(path.join(root, file), text);
      assert.equal((await reused())?.runtimeKey, undefined);
      assert.deepEqual(moduleNames((await compile()).result).sort(), [
        "entry.mjs",
        "packages/widget/source/value.ts",
      ]);
    });

interface LayoutChange {
  name: string;
  extends: string;
  files: Record<string, string>;
  link?: string | undefined;
  change: (root: string) => Promise<void>;
  modules: [before: string, after: string];
}

const built = "packages/widget/compiled/value.js";
const source = "packages/widget/source/value.ts";
const changes: LayoutChange[] = [
  {
    name: "a Yarn PnP file appears above the package configuration",
    extends: "@acme/layout",
    files: { [`${shared}/tsconfig.json`]: folders("compiled") },
    change: (root) => write(path.join(root, "packages/widget/.pnp.cjs"), ""),
    modules: [source, built],
  },
  {
    name: "the link of the configuration package moves",
    extends: "@acme/layout",
    files: {
      "packages/first/tsconfig.json": folders("other"),
      "packages/second/tsconfig.json": folders("compiled"),
    },
    link: "packages/first",
    change: async (root) => {
      await fs.rm(path.join(root, shared));
      await link(path.join(root, "packages/second"), path.join(root, shared));
    },
    modules: [built, source],
  },
  ...[undefined, "packages/first"].map((linked) => {
    const directory = linked ?? shared;
    return {
      name: `a folder of ${directory} becomes the base file`,
      extends: "@acme/layout/base",
      files: {
        [`${directory}/base.json`]: folders("other"),
        [`${directory}/base/notes.txt`]: "",
      },
      link: linked,
      change: async (root: string) => {
        const file = path.join(root, directory, "base");
        await fs.rm(file, { recursive: true });
        await write(file, folders("compiled"));
      },
      modules: [built, source] as LayoutChange["modules"],
    };
  }),
];
for (const capture of ["serveEdit", "full"] as const)
  for (const entry of changes)
    test(`a ${capture} bundle stops reusing a shared workspace layout when ${entry.name}`, async (context) => {
      const root = await nativeRoot(context);
      for (const [file, text] of Object.entries({
        "entry.mjs": 'export {value} from "widget";',
        "packages/widget/package.json":
          '{"name":"widget","exports":"./compiled/value.js"}',
        "packages/widget/tsconfig.json": JSON.stringify({
          extends: entry.extends,
        }),
        [built]: 'export const value = "Built";',
        [source]: 'export const value = "Source";',
        ...entry.files,
      }))
        await write(path.join(root, file), text);
      await link(
        path.join(root, "packages/widget"),
        path.join(root, "node_modules/widget"),
      );
      if (entry.link)
        await link(path.join(root, entry.link), path.join(root, shared));

      const params = nativeParams(root, {}, { dependencyRoot: root });
      const compile = () =>
        bundle(params, build, undefined, undefined, capture);
      const [before, after] = entry.modules;
      const first = await compile();
      assert.deepEqual(moduleNames(first.result).sort(), ["entry.mjs", before]);
      const reused = () => reuse([first.generation], params, capture);
      assert.equal(
        (await reused())?.runtimeKey,
        first.result.compiled.runtimeKey,
      );

      await entry.change(root);
      assert.equal((await reused())?.runtimeKey, undefined);
      assert.deepEqual(moduleNames((await compile()).result).sort(), [
        "entry.mjs",
        after,
      ]);
    });

test("a folder that becomes the base file during its capture ends the reuse", async (context) => {
  const root = await nativeRoot(context);
  const folder = path.join(root, shared, "base");
  for (const [file, text] of Object.entries({
    "entry.mjs": 'export {value} from "widget";',
    "packages/widget/package.json":
      '{"name":"widget","exports":"./compiled/value.js"}',
    "packages/widget/tsconfig.json": '{"extends":"@acme/layout/base"}',
    [built]: 'export const value = "Built";',
    [source]: 'export const value = "Source";',
    [`${shared}/base.json`]: folders("other"),
    [`${shared}/base/notes.txt`]: "",
  }))
    await write(path.join(root, file), text);
  await link(
    path.join(root, "packages/widget"),
    path.join(root, "node_modules/widget"),
  );

  const list = sync.readdirSync;
  const listing = context.mock.method(
    sync,
    "readdirSync",
    (...input: Parameters<typeof list>) => {
      const entries = list(...input);
      if (input[0] === folder && sync.statSync(folder).isDirectory()) {
        sync.rmSync(folder, { recursive: true });
        sync.writeFileSync(folder, folders("compiled"));
      }
      return entries;
    },
  );
  const params = nativeParams(root, {}, { dependencyRoot: root });
  const first = await bundle(params, build, undefined, undefined, "serveEdit");
  listing.mock.restore();
  assert.ok(sync.statSync(folder).isFile());
  assert.deepEqual(moduleNames(first.result).sort(), ["entry.mjs", built]);
  assert.equal(
    (await reuse([first.generation], params, "serveEdit"))?.runtimeKey,
    undefined,
  );
});
