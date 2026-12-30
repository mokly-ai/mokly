import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { CompiledGeneration } from "../packages/mokly/src/generated/sidecar/CompiledGeneration.js";
import {
  bundleResult,
  restore,
} from "../packages/mokly/src/sidecar/compiled.js";
import { jsonText } from "../packages/mokly/src/sidecar/json.js";
import { checkRecipeSize } from "../packages/mokly/src/sidecar/recipe-size.js";

import { bundleParams, startSidecar } from "./helpers/sidecar.js";
import { dependency, sidecarSources } from "./helpers/sidecar_sources.js";

function compiled(): CompiledGeneration {
  return {
    identity: "compiled",
    toolchain: "fixture",
    reuseEvidence: { complete: true, durable: false, inputs: {} },
    code: "module.exports={}",
    runtimeKey: "private",
    dependencyRoots: [],
    cssModules: [],
    sources: {},
    peers: {},
    inputs: {},
    metadataInputs: {},
    inputDirectories: {},
    metadataDirectories: {},
  };
}

test("bundle recipes carry one module graph and fail with a typed size diagnostic", () => {
  const params = bundleParams();
  const recipe = compiled();
  const modules = [{ path: "entry.ts", imports: [] }];
  const result = bundleResult(restore(params, recipe, modules), {
    reused: false,
  });
  assert.deepEqual(result.modules, modules);
  assert.ok(!Object.hasOwn(result.compiled, "modules"));
  assert.throws(
    () => checkRecipeSize(params, result, 64),
    (error: unknown) => {
      assert.ok(
        error &&
          typeof error === "object" &&
          "code" in error &&
          "message" in error,
      );
      assert.equal(error.code, "bundle-failed");
      assert.match(
        String(error.message),
        /needs \d+ bytes\. The sidecar limit is 64 bytes/,
      );
      return true;
    },
  );
  checkRecipeSize(params, result);
  result.compiled.reuseEvidence.inputs["/candidate"] = {
    kind: "directory",
    entries: [{ name: "a".repeat(4096), kind: "file", target: null }],
  };
  const oversized = result.compiled.reuseEvidence;
  assert.doesNotThrow(() => checkRecipeSize(params, result, 2048));
  assert.deepEqual(result.compiled.reuseEvidence, {
    complete: false,
    durable: false,
    inputs: {},
  });
  result.compiled.reuseEvidence = {
    ...oversized,
    complete: false,
    uncaptured: "serveEdit",
  };
  assert.doesNotThrow(() => checkRecipeSize(params, result, 2048));
  assert.deepEqual(result.compiled.reuseEvidence, {
    complete: false,
    durable: false,
    inputs: {},
  });
});

test("an oversized recipe loses the evidence of its template imports with the other evidence", () => {
  const params = bundleParams();
  const recipe = compiled();
  recipe.templateStarts = { ["/way".repeat(1024)]: "/kit" };
  const result = bundleResult(restore(params, recipe, []), { reused: false });
  checkRecipeSize(params, result, 2048);
  assert.equal(result.compiled.templateStarts, undefined);
  assert.equal(result.compiled.reuseEvidence.complete, false);
});

test("recipe size counts shared members once at exact transport limits", () => {
  const edge = '"\\\b\t\n\f\r\u0000\u001f é中😀\ud800x\udfff';
  for (const larger of ["restore", "response"]) {
    const params = bundleParams();
    const reads = { code: 0, path: 0 };
    const recipe = {
      ...compiled(),
      get code() {
        reads.code += 1;
        return edge;
      },
      sources: { [edge]: edge },
      reuseEvidence: {
        complete: true,
        durable: false,
        inputs: { [edge]: { kind: "file" as const, digest: edge } },
      },
    };
    const result: BundleResult = {
      generation: edge,
      compiled: recipe,
      modules: [
        {
          get path() {
            reads.path += 1;
            return edge;
          },
          imports: [edge],
        },
      ],
      reused: false,
      ...(larger === "response"
        ? { unmappedDependencyDirectories: [edge.repeat(256)] }
        : {}),
    };
    const envelopeBytes = () => {
      const id = "18446744073709551615";
      const response = Buffer.byteLength(
        `{"id":${id},"result":${jsonText(result)}}`,
      );
      const restored = Buffer.byteLength(
        `{"id":${id},"method":"restoreGeneration","params":${jsonText({ generation: result.generation, params, compiled: result.compiled, modules: result.modules })}}`,
      );
      assert.equal(response > restored, larger === "response");
      return Math.max(response, restored);
    };
    const bytes = envelopeBytes();
    const evidence = recipe.reuseEvidence;
    reads.code = reads.path = 0;
    assert.doesNotThrow(() => checkRecipeSize(params, result, bytes));
    assert.deepEqual(reads, { code: 1, path: 1 });
    assert.equal(result.compiled.reuseEvidence, evidence);
    assert.doesNotThrow(() => checkRecipeSize(params, result, bytes - 1));
    assert.deepEqual(result.compiled.reuseEvidence, {
      complete: false,
      durable: false,
      inputs: {},
    });
    const reducedBytes = envelopeBytes();
    assert.doesNotThrow(() => checkRecipeSize(params, result, reducedBytes));
    assert.throws(() => checkRecipeSize(params, result, reducedBytes - 1), {
      code: "bundle-failed",
      message: `Compiled bundle data needs ${reducedBytes} bytes. The sidecar limit is ${reducedBytes - 1} bytes. Reduce the bundle and retry.`,
    });
  }
});

test("failed peer resolution cannot fall through to a native parent installation", () => {
  const params = bundleParams();
  const native = createRequire(path.join(params.sourceRoot, "package.json"));
  assert.ok(native.resolve("react"));
  const recipe = compiled();
  recipe.peers.react = null;
  const generation = restore(params, recipe, []);
  for (const action of [
    () => generation.require("react"),
    () => generation.require.resolve("react"),
  ]) {
    assert.throws(action, { code: "MODULE_NOT_FOUND" });
  }
});

test("a failed peer lookup remains explicit in a real bundle recipe", async (context) => {
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const params = bundleParams({
    entryFiles: ["screen.mockup.tsx"],
    parts: [{}],
    storiesFiles: [],
  });
  params.moduleResolution.aliases["react/package.json"] =
    "missing-react-manifest";
  const native = createRequire(path.join(params.sourceRoot, "package.json"));
  assert.ok(native.resolve("react/package.json"));
  const result = await sidecar.call<BundleResult>("bundle", params);
  assert.equal(result.compiled.peers["react/package.json"], null);
  assert.throws(
    () =>
      restore(params, result.compiled, result.modules).require.resolve(
        "react/package.json",
      ),
    { code: "MODULE_NOT_FOUND" },
  );
});

for (const linked of [false, true]) {
  test(`restored runtime requires map importer directories with linked root=${linked}`, async (context) => {
    const { root, head, base } = await sidecarSources(context);
    await dependency(head, "fixture-runtime", "module.exports='root';", "cjs");
    const selected = await dependency(
      path.join(head, "packages/ui"),
      "fixture-runtime",
      "module.exports='nearer';",
      "cjs",
    );
    for (const [directory, value] of [
      [head, "head"],
      [base, "base"],
    ]) {
      await fs.mkdir(path.join(directory!, "packages/ui"), { recursive: true });
      await fs.writeFile(
        path.join(directory!, "packages/ui/local.cjs"),
        `module.exports='${value}';`,
      );
    }
    const sourceRoot = linked ? path.join(root, "linked-base") : base;
    if (linked) await fs.symlink(base, sourceRoot, "junction");
    const params = bundleParams({
      sourceRoot,
      repositoryRoots: [head],
      configurationDirectory: "packages/ui",
      entryFiles: [],
      storiesFiles: [],
      parts: [{}],
      moduleResolution: {
        ...bundleParams().moduleResolution,
        dependencyRoot: head,
        packageRoots: [head],
      },
    });
    const recipe = compiled();
    assert.ok(!Object.hasOwn(recipe.peers, "fixture-runtime"));
    const generation = restore(params, recipe, []);
    assert.equal(generation.require("fixture-runtime"), "nearer");
    assert.equal(
      generation.require.resolve("fixture-runtime"),
      await fs.realpath(path.join(selected, "index.cjs")),
    );
    assert.equal(generation.require("./local.cjs"), "base");
  });
}
