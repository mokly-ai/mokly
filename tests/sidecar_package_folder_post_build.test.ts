import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";
import { PlanBuilder } from "../packages/mokly/src/sidecar/resolution-plan.js";

import { link, write } from "./helpers/native_resolution.js";
import { folderPackage } from "./helpers/package_folder.js";
import type { FolderCase } from "./helpers/package_folder.js";

const preferred = 'export const value="preferred-file";';

/** Write a file after esbuild returns and before the sidecar records its checks. */
function buildThenWrite(file: string): typeof build {
  return async (options) => {
    const result = await build(options);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, preferred);
    return result;
  };
}

const appearances: Array<FolderCase & { planned?: boolean }> = [
  { name: "a file before the index", route: "installed" },
  { name: "a file before the index of a plan", planned: true },
  {
    name: "an earlier index extension",
    preferred: "lib/value/index.ts",
  },
  {
    name: "a main target before the index",
    nestedManifest: '{"main":"./dist"}',
    preferred: "lib/value/dist/index.js",
  },
  {
    name: "a file of an internal bare remap",
    manifest: '{"name":"chosen","imports":{"#sub/":"other/sub/"}}',
    request: "#sub/value",
    original: "node_modules/other/sub/value/index.js",
    preferred: "node_modules/other/sub/value.ts",
  },
];

for (const row of appearances)
  test(`a marked compile is not reused after ${row.name} appears behind esbuild`, async (context) => {
    const fixture = await folderPackage(context, row);
    const plan = new PlanBuilder();
    plan.addImport(
      path.join(fixture.root, "entry.mjs"),
      row.request ?? "chosen/sub/value",
      "import-statement",
      fixture.original,
      true,
    );
    const first = await bundle(
      fixture.params,
      buildThenWrite(fixture.preferred),
      undefined,
      undefined,
      "serveEdit",
      row.planned ? plan.plan : undefined,
    );
    assert.match(first.result.compiled.code, /original-index/);
    assert.deepEqual(first.result.compiled.reuseEvidence, {
      complete: false,
      durable: false,
      inputs: {},
    });
    assert.equal(
      (await reuse([first.generation], fixture.params, "serveEdit"))
        ?.runtimeKey,
      undefined,
    );
    const fresh = await bundle(
      fixture.params,
      build,
      undefined,
      undefined,
      "serveEdit",
    );
    assert.match(fresh.result.compiled.code, /preferred-file/);
    assert.equal(
      fresh.result.compiled.reuseEvidence.uncaptured,
      "serveEdit",
      "a compile of the settled folder keeps edit reuse",
    );
  });

test("a marked compile is not reused after an earlier file appears in another case", async (context) => {
  const fixture = await folderPackage(context, { name: "case" });
  const first = await bundle(
    fixture.params,
    buildThenWrite(path.join(fixture.pkg, "lib/VALUE.ts")),
    undefined,
    undefined,
    "serveEdit",
  );
  assert.match(first.result.compiled.code, /original-index/);
  assert.equal(first.result.compiled.reuseEvidence.uncaptured, undefined);
});

test("each target that reaches the selected module needs its own order check", async (context) => {
  const fixture = await folderPackage(context, {
    name: "linked condition targets",
    route: "installed",
    manifest:
      '{"name":"chosen","exports":{"./sub/":{"require":"./lib/","import":"./one/"}}}',
  });
  await link(
    path.join(fixture.pkg, "lib/value"),
    path.join(fixture.pkg, "one/value"),
  );
  const first = await bundle(
    fixture.params,
    buildThenWrite(path.join(fixture.pkg, "one/value.ts")),
    undefined,
    undefined,
    "serveEdit",
  );
  assert.match(first.result.compiled.code, /original-index/);
  assert.equal(first.result.compiled.reuseEvidence.uncaptured, undefined);
});

interface OrderCase extends FolderCase {
  entry?: string;
  extensions?: string[];
}

const orders: OrderCase[] = [
  {
    name: "an installed JavaScript file beside a TypeScript file",
    route: "installed",
    original: "lib/value.js",
    extra: ["lib/value.ts"],
  },
  {
    name: "a source TypeScript file beside a JavaScript file",
    original: "lib/value.ts",
    extra: ["lib/value.js"],
  },
  {
    name: "a configured extension order",
    original: "lib/value.js",
    extra: ["lib/value.ts"],
    extensions: [".js", ".ts"],
  },
  {
    name: "a module field beside index files",
    original: "lib/value/chosen.js",
    extra: ["lib/value/index.js"],
    nestedManifest: '{"module":"./chosen.js"}',
  },
  {
    name: "a required index file beside a module field",
    extra: ["lib/value/other.js"],
    nestedManifest: '{"module":"./other.js"}',
    entry: 'export const value = require("chosen/sub/value").value;',
  },
  {
    name: "a configured main field beside main",
    original: "lib/value/chosen.js",
    extra: ["lib/value/other.js"],
    nestedManifest: '{"main":"./other.js","style":"./chosen.js"}',
    mainFields: ["style", "main"],
  },
  {
    name: "a workspace source of a built main target",
    original: "lib/value/src/index.ts",
    extra: ["lib/value/dist/index.js"],
    nestedManifest: '{"name":"inner","main":"./dist/index.js"}',
  },
];

for (const row of orders)
  test(`marked folder reuse survives ${row.name}`, async (context) => {
    const fixture = await folderPackage(context, row);
    if (row.entry) await write(path.join(fixture.root, "entry.mjs"), row.entry);
    fixture.params.moduleResolution.resolveExtensions = row.extensions ?? [];
    const first = await bundle(
      fixture.params,
      build,
      undefined,
      undefined,
      "serveEdit",
    );
    assert.match(first.result.compiled.code, /original-index/);
    assert.doesNotMatch(first.result.compiled.code, /unused-index/);
    assert.equal(
      (await reuse([first.generation], fixture.params, "serveEdit"))
        ?.runtimeKey,
      first.result.compiled.runtimeKey,
    );
  });
