import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";
import { evaluate } from "../packages/mokly/src/sidecar/evaluate.js";

import { configDirPaths } from "./helpers/config_dir.js";
import { write } from "./helpers/native_resolution.js";

test("marked edits reuse a source behind an extension-only paths target until an earlier target appears", async (context) => {
  const { root, params } = await configDirPaths(context);
  await write(
    path.join(root, "tsconfig.json"),
    '{"compilerOptions":{"paths":{"hidden":["./one/.js","./two/.js"]}}}',
  );
  await write(path.join(root, "entry.mjs"), "export {value} from 'hidden';");
  await write(path.join(root, "one/other.ts"), "export {};");
  await write(path.join(root, "two/.ts"), "export const value='two';");
  const first = await bundle(params, build, undefined, undefined, "serveEdit");
  assert.equal(evaluate(first.generation).entries["entry.mjs"]!.value, "two");
  assert.equal(
    (await reuse([first.generation], params, "serveEdit"))?.runtimeKey,
    first.generation.runtimeKey,
  );
  await write(path.join(root, "one/.ts"), "export const value='one';");
  const fresh = await bundle(params, build, undefined, undefined, "serveEdit");
  assert.equal(evaluate(fresh.generation).entries["entry.mjs"]!.value, "one");
  assert.equal(
    (await reuse([first.generation], params, "serveEdit"))?.runtimeKey,
    undefined,
    "a rewritten source of an earlier target must reject marked reuse",
  );
});
