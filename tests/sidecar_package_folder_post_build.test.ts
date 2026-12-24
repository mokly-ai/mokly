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
    name: "a file beside a main target with a final slash",
    nestedManifest: '{"main":"./dist/"}',
    original: "lib/value/dist/index.js",
    preferred: "lib/value/dist.ts",
  },
  {
    name: "a TypeScript file of a bare extension",
    request: "chosen/sub/.js",
    original: "lib/.js/index.js",
    preferred: "lib/.ts",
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

test("a marked compile is not reused after a file appears beside a link in another case", async (context) => {
  const fixture = await folderPackage(context, { name: "case collision" });
  await fs.promises.symlink(
    "./value/index.js",
    path.join(fixture.pkg, "lib/VALUE.ts"),
    "file",
  );
  const first = await bundle(
    fixture.params,
    buildThenWrite(fixture.preferred),
    undefined,
    undefined,
    "serveEdit",
  );
  assert.match(first.result.compiled.code, /original-index/);
  assert.equal(
    (await reuse([first.generation], fixture.params, "serveEdit"))?.runtimeKey,
    undefined,
  );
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

for (const appears of [false, true])
  test(`a CSS import ${appears ? "ends" : "keeps"} marked folder reuse ${appears ? "after an earlier style appears" : "beside a script"}`, async (context) => {
    const fixture = await folderPackage(context, {
      name: "style",
      route: "installed",
      original: "lib/value/chosen.style",
      nestedManifest: '{"main":"./chosen.style"}',
      extra: ["lib/value.js"],
    });
    await write(fixture.original, ".chosen { color: red; }");
    await write(path.join(fixture.root, "entry.mjs"), 'import "./own.style";');
    await write(
      path.join(fixture.root, "own.style"),
      '@import "chosen/sub/value";',
    );
    const settings = fixture.params.moduleResolution;
    settings.resolveExtensions = [".js", ".style"];
    settings.loaders = { ".style": "css" };
    const first = await bundle(
      fixture.params,
      appears
        ? buildThenWrite(path.join(fixture.pkg, "lib/value.style"))
        : build,
      undefined,
      undefined,
      "serveEdit",
    );
    assert.ok(
      first.result.modules.some(({ path }) => path.endsWith("chosen.style")),
    );
    assert.equal(
      (await reuse([first.generation], fixture.params, "serveEdit"))
        ?.runtimeKey,
      appears ? undefined : first.result.compiled.runtimeKey,
    );
  });
