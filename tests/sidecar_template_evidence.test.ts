import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { build } from "esbuild";

import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";

import {
  link,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";

const text = "export default 1;";

/** A bundle whose template import reads `kit`, a folder with no static import. */
async function project(
  context: TestContext,
  pattern = "../kit/${n}.mjs",
  files = ["a.mjs"],
) {
  const root = await nativeRoot(context);
  const kit = path.join(root, "kit");
  await fs.mkdir(kit);
  for (const file of files) await write(path.join(kit, file), text);
  await write(
    path.join(root, "src/entry.mjs"),
    `const n = "a"; export const load = () => import(\`${pattern}\`);`,
  );
  const params = nativeParams(root, { entryFiles: ["src/entry.mjs"] });
  const compile = async () => {
    const { generation, result } = await bundle(params, build);
    const reused = async () =>
      (await reuse([generation], params)) !== undefined;
    return { imports: result.compiled.templateImports, reused };
  };
  return { root, kit, compile };
}

test("a file that a template import matches ends the reuse of a bundle", async (context) => {
  const { kit, compile } = await project(context);
  const { imports, reused } = await compile();
  assert.deepEqual(imports, [
    {
      directory: kit,
      name: "kit",
      expression: "^(?:[^/]*(?:/|$))*[^/]*\\.mjs$",
      nested: true,
      files: ["a.mjs"],
    },
  ]);
  for (const file of ["b.mjs", "c/b.mjs", "c/d/e/b.mjs"]) {
    await write(path.join(kit, file), text);
    assert.ok(!(await reused()), file);
    await fs.rm(path.join(kit, file));
    assert.ok(await reused(), `without ${file}`);
  }
  await fs.rm(path.join(kit, "a.mjs"));
  assert.ok(!(await reused()), "a match is gone");
});

test("the first match of a template import ends the reuse of a bundle", async (context) => {
  const { kit, compile } = await project(context, undefined, []);
  const { reused } = await compile();
  for (const file of [
    "notes.txt",
    "c/notes.txt",
    ".git/b.mjs",
    "c/node_modules/p/b.mjs",
  ])
    await write(path.join(kit, file), text);
  await fs.mkdir(path.join(kit, "folder.mjs"));
  await link(
    path.join(kit, "gone.mjs"),
    path.join(kit, "dangling.mjs"),
    "file",
  );
  await link(path.join(kit, "loop.mjs"), path.join(kit, "loop.mjs"), "file");
  assert.ok(await reused(), "no file is a match");
  await write(path.join(kit, "c/b.mjs"), text);
  assert.ok(!(await reused()));
  assert.ok(await (await compile()).reused());
});

test("a template import with one folder reads no folder below it", async (context) => {
  const { kit, compile } = await project(context, "../kit/a${n}.mjs", []);
  const { reused } = await compile();
  await write(path.join(kit, "b.mjs"), text);
  await write(path.join(kit, "c/ab.mjs"), text);
  assert.ok(await reused());
  await write(path.join(kit, "ab.mjs"), text);
  assert.ok(!(await reused()));
});

test("a linked folder and a linked file count for a template import as for esbuild", async (context) => {
  const { root, kit, compile } = await project(context, "./l/${n}.mjs");
  await write(path.join(root, "other.mjs"), text);
  await link(kit, path.join(root, "src/l"));
  const { imports, reused } = await compile();
  assert.deepEqual(
    imports!.map(({ name }) => name),
    ["kit"],
  );
  await link(path.join(root, "other.mjs"), path.join(kit, "c/b.mjs"), "file");
  assert.ok(!(await reused()));
  const next = await compile();
  assert.deepEqual(next.imports![0]!.files, ["a.mjs", "c/b.mjs"]);
  assert.ok(await next.reused());
});
