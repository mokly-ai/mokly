import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";

import { link, write } from "./helpers/native_resolution.js";
import { folderPackage } from "./helpers/package_folder.js";

const cases = [
  {
    name: "a skipped dangling link becomes a file",
    preferred: "lib/value.ts",
    target: "file",
    reused: false,
    code: /preferred-file/,
  },
  {
    name: "a skipped dangling link points to a file",
    preferred: "lib/value/index.ts",
    target: "link",
    reused: false,
    code: /preferred-file/,
  },
  {
    name: "a skipped dangling link points to another absent file",
    preferred: "lib/value.ts",
    target: "absent",
    reused: true,
    code: /original-index/,
  },
  {
    name: "a dangling link after the selected module becomes a file",
    preferred: "lib/value/index.json",
    target: "file",
    reused: true,
    code: /original-index/,
  },
] as const;

for (const row of cases)
  test(`marked folder reuse ${row.reused ? "survives when" : "ends when"} ${row.name}`, async (context) => {
    const fixture = await folderPackage(context, {
      name: row.name,
      preferred: row.preferred,
      brokenCandidate: true,
    });
    const compile = () =>
      bundle(fixture.params, build, undefined, undefined, "serveEdit");
    const first = await compile();
    assert.match(first.result.compiled.code, /original-index/);
    assert.equal(
      (await reuse([first.generation], fixture.params, "serveEdit"))
        ?.runtimeKey,
      first.result.compiled.runtimeKey,
    );
    const other = path.join(fixture.root, "targets/other.ts");
    if (row.target === "link")
      await write(other, 'export const value="preferred-file";');
    await fs.unlink(fixture.preferred);
    if (row.target === "file")
      await write(fixture.preferred, 'export const value="preferred-file";');
    else await fs.symlink(other, fixture.preferred, "file");
    assert.match((await compile()).result.compiled.code, row.code);
    assert.equal(
      (await reuse([first.generation], fixture.params, "serveEdit"))
        ?.runtimeKey,
      row.reused ? first.result.compiled.runtimeKey : undefined,
    );
  });

test("marked folder reuse ends when a skipped folder link becomes a file", async (context) => {
  const fixture = await folderPackage(context, { name: "folder link" });
  const folder = path.join(fixture.root, "other");
  await write(path.join(folder, "unrelated.js"), "export {};");
  await link(folder, fixture.preferred);
  const compile = () =>
    bundle(fixture.params, build, undefined, undefined, "serveEdit");
  const first = await compile();
  assert.match(first.result.compiled.code, /original-index/);
  assert.equal(
    (await reuse([first.generation], fixture.params, "serveEdit"))?.runtimeKey,
    first.result.compiled.runtimeKey,
  );
  await fs.unlink(fixture.preferred);
  await fixture.addPreferred();
  assert.match((await compile()).result.compiled.code, /preferred-file/);
  assert.equal(
    (await reuse([first.generation], fixture.params, "serveEdit"))?.runtimeKey,
    undefined,
  );
});

test("a relative dangling link starts at the real folder of its linked parent", async (context) => {
  const fixture = await folderPackage(context, {
    name: "linked parent",
    original: "real/deep/lib/value/index.js",
  });
  await link(
    path.join(fixture.pkg, "real/deep/lib"),
    path.join(fixture.pkg, "lib"),
  );
  await fs.symlink("../target.ts", fixture.preferred, "file");
  await write(path.join(fixture.pkg, "target.ts"), "export {};");
  const compile = () =>
    bundle(fixture.params, build, undefined, undefined, "serveEdit");
  const first = await compile();
  assert.match(first.result.compiled.code, /original-index/);
  assert.equal(
    (await reuse([first.generation], fixture.params, "serveEdit"))?.runtimeKey,
    first.result.compiled.runtimeKey,
  );
  await write(
    path.join(fixture.pkg, "real/deep/target.ts"),
    'export const value="preferred-file";',
  );
  assert.match((await compile()).result.compiled.code, /preferred-file/);
  assert.equal(
    (await reuse([first.generation], fixture.params, "serveEdit"))?.runtimeKey,
    undefined,
  );
});
