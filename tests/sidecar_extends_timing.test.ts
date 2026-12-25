import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import { metadataRuntime } from "../packages/mokly/src/sidecar/metadata-proof.js";

import {
  compiledValue,
  compileProject,
  config,
  extending,
  mapping,
  reused,
  save,
  saveProject,
} from "./helpers/extends_project.js";
import { matureMetadata } from "./helpers/mature_metadata.js";
import { link, nativeParams, nativeRoot } from "./helpers/native_resolution.js";

/** Run a change once: before the first esbuild call, or after the second and last one. */
function racing(change: () => Promise<void>, when: "before" | "after") {
  const state = { calls: 0, changes: 0 };
  const compile = (async (options) => {
    state.calls += 1;
    const run = async () => {
      state.changes += 1;
      await change();
    };
    if (when === "before" && state.calls === 1) await run();
    const result = await build(options);
    if (when === "after" && state.calls === 2) await run();
    return result;
  }) as typeof build;
  return { compile, state };
}

for (const [name, when, files, change] of [
  [
    "a base edit after the last esbuild call",
    "after",
    {
      "tsconfig.json": extending("fixture-config/base.json"),
      [config + "base.json"]: mapping("old"),
    },
    { [config + "base.json"]: mapping("new") },
  ],
  [
    "another extends value before the first esbuild call",
    "before",
    {
      "tsconfig.json": extending("./a.json"),
      "a.json": mapping("old"),
      "b.json": mapping("one/added", "old"),
      "src/one/keep.txt": "",
    },
    { "tsconfig.json": extending("./b.json") },
  ],
  [
    "another paths map before the first esbuild call",
    "before",
    { "tsconfig.json": mapping("old"), "src/one/keep.txt": "" },
    { "tsconfig.json": mapping("one/added", "old") },
  ],
] as const)
  test(`${name} drops the edit marker`, async (context) => {
    const root = await nativeRoot(context);
    await saveProject(root, files);
    const params = nativeParams(root);
    const { compile, state } = racing(() => save(root, change), when);
    const first = await compileProject(params, "serveEdit", compile);
    assert.equal(state.changes, 1);
    if (when === "after") assert.equal(state.calls, 2);
    assert.equal(compiledValue(first), "old");
    assert.equal(first.result.compiled.reuseEvidence.uncaptured, undefined);
    assert.equal(await reused(first, params, "serveEdit"), false);
  });

const nested = "sub/node_modules/fixture-config";
const nestedFiles = {
  "entry.mjs": "export {value} from './sub/index.mjs';",
  "sub/index.mjs": "export {value} from 'fixture';",
  "sub/tsconfig.json": extending("fixture-config/base.json"),
  "node_modules/fixture/index.js": "export const value='old';",
};
const old = mapping("../../src/old");
const newer = mapping("../../src/new", "../../src/old");

for (const [name, before, after, store] of [
  ["changes", old, newer, undefined],
  ["appears", undefined, newer, undefined],
  ["disappears", old, undefined, undefined],
  ["disappears behind its link", old, undefined, "store/1"],
] as const)
  test(`a nested chain drops the edit marker when its base ${name} during the compile`, async (context) => {
    const young = new Set<string>();
    matureMetadata(context, new Set(), young);
    for (const raced of [false, true]) {
      const root = await nativeRoot(context);
      const folder = path.join(root, store ?? nested);
      const place = async (text: string | undefined) => {
        if (text === undefined)
          await fs.rm(folder, { force: true, recursive: true });
        else await save(folder, { "base.json": text });
      };
      await saveProject(root, nestedFiles);
      await place(before);
      if (store) await link(folder, path.join(root, nested));
      const params = nativeParams(root);
      const { compile, state } = racing(async () => {
        if (!raced) return;
        // The edit is young at the compile start, not at the later check.
        const checked = metadataRuntime.now() + 10_000_000_000n;
        context.mock.method(metadataRuntime, "now", () => checked);
        await place(after);
        young
          .add(path.join(folder, "base.json"))
          .add(folder)
          .add(path.dirname(folder));
      }, "after");
      const first = await compileProject(params, "serveEdit", compile);
      assert.equal(state.calls, 2);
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
