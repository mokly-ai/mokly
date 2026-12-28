import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleReply } from "../packages/mokly/src/generated/sidecar/BundleReply.js";
import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import { fileState } from "../packages/mokly/src/sidecar/file-states.js";
import { checkRecipeSize } from "../packages/mokly/src/sidecar/recipe-size.js";

import { bundleParams, startSidecar } from "./helpers/sidecar.js";

function opened(context: TestContext, stat: object) {
  const open = context.mock.method(fs, "openSync", () => 17);
  const stats = context.mock.method(fs, "fstatSync", () => stat);
  const close = context.mock.method(fs, "closeSync", () => undefined);
  return { open, stats, close };
}

test("a state holds the exact identity, length, and time of a regular file", (context) => {
  const { stats, close } = opened(context, {
    isFile: () => true,
    dev: -1n,
    ino: 9007199254740993n,
    size: 12n,
    mtimeNs: 1700000000123456700n,
  });
  assert.equal(
    fileState("module.ts"),
    "18446744073709551615:9007199254740993:12:1700000000123456700",
  );
  assert.deepEqual(stats.mock.calls[0]!.arguments, [17, { bigint: true }]);
  assert.equal(close.mock.callCount(), 1);
});

test("a directory and a file that cannot be opened have no state", (context) => {
  const { open, close } = opened(context, { isFile: () => false });
  assert.equal(fileState("folder"), undefined);
  assert.equal(close.mock.callCount(), 1);
  open.mock.mockImplementation(() => {
    throw Object.assign(new Error("missing"), { code: "ENOENT" });
  });
  assert.equal(fileState("absent"), undefined);
  assert.equal(close.mock.callCount(), 1);
});

test("an oversized reply drops its read states before its reuse evidence", async (context) => {
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const params = bundleParams({ entryFiles: ["screen.mockup.tsx"] });
  const result = await sidecar.call<BundleResult>("bundle", params);
  const evidence = result.compiled.reuseEvidence;
  assert.ok(Object.keys(evidence.inputs).length);
  delete result.plan;
  delete result.readStates;
  const limit = Buffer.byteLength(JSON.stringify({ params, result })) + 1024;
  result.readStates = { ["a".repeat(limit)]: "1:2:3:4" };
  checkRecipeSize(params, result, limit);
  assert.equal(result.readStates, undefined);
  assert.equal(result.compiled.reuseEvidence, evidence);
});

for (const vite of [false, true])
  test(`a new and a restored compile with vite=${vite} give the state of each module that is not a stylesheet`, async (context) => {
    const sidecar = startSidecar(context);
    await sidecar.call("hello");
    const settings = bundleParams({
      entryFiles: ["screen.mockup.tsx"],
      storiesFiles: [],
      vite,
    });
    const params = { ...settings, capture: "serveEdit" };
    const result = await sidecar.call<BundleResult>("bundle", params);
    const files = result.modules
      .map((module) => module.path)
      .filter(
        (name) => !name.endsWith(".css") && !name.startsWith("node_modules/"),
      );
    assert.ok(files.length > 1);
    for (const name of files)
      assert.equal(
        result.readStates?.[name],
        fileState(path.join(params.sourceRoot, name)),
        name,
      );
    const next = startSidecar(context);
    await next.call("hello");
    await next.call("restoreGeneration", {
      generation: "restored",
      params: settings,
      compiled: result.compiled,
      modules: result.modules,
    });
    const reply = await next.call<BundleReply>("bundle", params);
    assert.ok("restoredGeneration" in reply);
    for (const name of files)
      assert.equal(reply.readStates?.[name], result.readStates![name], name);
  });
