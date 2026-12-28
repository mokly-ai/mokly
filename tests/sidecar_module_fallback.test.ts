import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import type { BundleParams } from "../packages/mokly/src/generated/sidecar/BundleParams.js";
import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import { bundle, bundleWith } from "../packages/mokly/src/sidecar/bundle.js";
import { unmeasured } from "../packages/mokly/src/sidecar/measurements.js";

import { matureMetadata } from "./helpers/mature_metadata.js";
import {
  countedCompile,
  editFingerprint,
  link,
  linkedIndex,
  moduleNames,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";

interface Row {
  name: string;
  /** What the consumer imports, and in the first table also requires. */
  specifier: string | ((root: string) => string);
  /** The folder with a `module` field and a linked index file. */
  folder: string;
  files?: (root: string) => Record<string, string>;
  links?: Record<string, string>;
  consumer?: string;
  resolution?: Partial<BundleParams["moduleResolution"]>;
  /** The file that the index link reaches, or no such link. */
  index?: string | false;
  indexName?: string;
}

const consumer = "node_modules/user/consumer.mjs";
const user = (value: object) => ({
  "node_modules/user/package.json": JSON.stringify({ name: "user", ...value }),
});
const config = (compilerOptions: object) => ({
  "tsconfig.json": JSON.stringify({ compilerOptions }),
});

async function project(root: string, row: Row, required: boolean) {
  const { specifier, folder, index = `${folder}/main.cjs` } = row;
  const from = row.consumer ?? consumer;
  const name = JSON.stringify(
    typeof specifier === "string" ? specifier : specifier(root),
  );
  await linkedIndex(path.join(root, folder));
  await fs.rm(path.join(root, folder, "index.js"));
  if (index) {
    await write(path.join(root, index), 'module.exports = "main";');
    await link(
      path.join(root, index),
      path.join(root, folder, row.indexName ?? "index.js"),
      "file",
    );
  }
  await write(
    path.join(root, from),
    `export { default as value } from ${name};` +
      (required ? `export const required = require(${name});` : ""),
  );
  await write(path.join(root, "entry.mjs"), `export * from "./${from}";`);
  for (const [file, text] of Object.entries(row.files?.(root) ?? {}))
    await write(path.join(root, file), text);
  for (const [file, target] of Object.entries(row.links ?? {}))
    await link(path.join(root, target), path.join(root, file));
  return nativeParams(root, {}, row.resolution);
}

/** The evidence of a `#` import is incomplete, so its identity is random. */
async function assertFullPath(params: BundleParams, result: BundleResult) {
  const full = await bundleWith(params, build, unmeasured, { mode: "full" });
  assert.deepEqual(editFingerprint(result), editFingerprint(full.result));
}

const moved: Row[] = [
  {
    name: "an alias of a package",
    specifier: "shortcut",
    folder: "node_modules/dual",
    resolution: { aliases: { shortcut: "dual" } },
  },
  {
    name: "an alias of a local folder",
    specifier: "shortcut",
    folder: "dual",
    resolution: { aliases: { shortcut: "./dual" } },
  },
  {
    name: "an absolute import that `paths` redirects",
    specifier: (root) => `${root.replaceAll("\\", "/")}/written`,
    folder: "dual",
    consumer: "consumer.mjs",
    files: (root) =>
      config({
        paths: { [`${root.replaceAll("\\", "/")}/written`]: ["./dual"] },
      }),
  },
  {
    name: "an alias that `baseUrl` places",
    specifier: "shortcut",
    folder: "library/dual",
    files: () => config({ baseUrl: "./library" }),
    resolution: { aliases: { shortcut: "dual" } },
  },
  {
    name: "a folder key of the own `exports`",
    specifier: "user/features/dual",
    folder: "node_modules/user/out/dual",
    files: () => user({ exports: { "./features/": "./out/" } }),
  },
  {
    name: "a folder key of the `exports` of a package",
    specifier: "other/features/dual",
    folder: "node_modules/other/out/dual",
    files: () => ({
      "node_modules/other/package.json":
        '{"name":"other","exports":{"./features/":"./out/"}}',
    }),
  },
  {
    name: "an `imports` key that names a package",
    specifier: "#dual",
    folder: "node_modules/dual",
    files: () => user({ imports: { "#dual": "dual" } }),
  },
  {
    name: "a folder key of `imports`",
    specifier: "#features/dual",
    folder: "node_modules/user/out/dual",
    files: () => user({ imports: { "#features/": "./out/" } }),
  },
  ...["./dual/", "./dual/."].map((specifier) => ({
    name: `a folder that ${specifier} names beside the file of its index link`,
    specifier,
    folder: "dual",
    consumer: "consumer.mjs",
    index: "dual.js",
  })),
  {
    name: "a linked installation whose index link reaches an outer package",
    specifier: "dual",
    folder: "store/dual",
    links: { "node_modules/user/node_modules/dual": "store/dual" },
    index: "node_modules/dual/main.cjs",
    files: () => ({
      "node_modules/dual/package.json": '{"name":"dual","main":"main.cjs"}',
    }),
  },
  {
    name: "an index name with a capital letter that esbuild folds",
    specifier: "./dual",
    folder: "dual",
    consumer: "consumer.mjs",
    indexName: "\u0130ndex.js",
  },
];

for (const row of moved)
  test(`an import keeps its module file beside a linked index: ${row.name}`, async (context) => {
    const params = await project(await nativeRoot(context), row, true);
    const { result } = await bundle(params, build);
    const names = moduleNames(result);
    assert.ok(names.includes(`${row.folder}/module.mjs`), names.join());
    await assertFullPath(params, result);
  });

const settled: Row[] = [
  {
    name: "an index link with an extension that esbuild does not try",
    specifier: "./dual",
    folder: "dual",
    consumer: "consumer.mjs",
    index: "dual/module.mjs",
    indexName: "index.md",
    files: () => ({ "dual/module.mjs": 'export default "module";' }),
  },
  {
    name: "an alias that hides an unreadable package",
    specifier: "old",
    folder: "dual",
    index: false,
    files: () => ({
      "ordinary.mjs": 'export default "ordinary";',
      "node_modules/old/package.json": "not JSON",
    }),
    resolution: { aliases: { old: "./ordinary.mjs" } },
  },
];

for (const row of settled)
  test(`a native result stands after one compile: ${row.name}`, async (context) => {
    const params = await project(await nativeRoot(context), row, false);
    const counted = countedCompile();
    const { result } = await bundle(params, counted.compile);
    assert.equal(counted.counts.compilations, 1);
    await assertFullPath(params, result);
  });

test("a guarded edit is discarded when an index link goes after its compile", async (context) => {
  const root = await nativeRoot(context);
  const entry = path.join(root, "entry.mjs");
  const dual = path.join(root, "nested/dual");
  const index = path.join(dual, "index.js");
  await write(
    entry,
    'export { value } from "./dual"; export { added } from "./nested/new.mjs";',
  );
  await write(path.join(root, "dual.js"), 'export const value = "value";');
  await write(
    path.join(root, "nested/new.mjs"),
    'import added from "./dual"; import "./stable/main.cjs"; export { added };',
  );
  await linkedIndex(dual);
  const target = path.join(root, "nested/stable/main.cjs");
  await write(target, 'module.exports = "main";');
  await fs.rm(index);
  await link(target, index, "file");
  const changed = matureMetadata(context);
  const params = nativeParams(root);
  const compile: typeof build = async (options) => {
    const result = await build(options);
    await fs.rm(index, { force: true });
    changed(dual);
    return result;
  };
  const { result } = await bundle(
    params,
    compile,
    undefined,
    undefined,
    "serveEdit",
    {
      paths: [entry, path.join(root, "dual.js")],
      imports: [[0, "./dual", "import-statement", 1, true]],
    },
  );
  assert.ok(moduleNames(result).includes("nested/dual/module.mjs"));
});
