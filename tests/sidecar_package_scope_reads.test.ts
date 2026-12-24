import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { PackageScope } from "../packages/mokly/src/sidecar/package-scope.js";

import {
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";

for (const [manifest, kept] of [
  ['{"sideEffects":true,"sideEffects":false}', true],
  ['{"sideEffects":false,"sideEffects":true}', false],
] as const)
  test(`a compile uses the first repeated side-effect flag: ${manifest}`, async (context) => {
    const root = await nativeRoot(context);
    await write(path.join(root, "package.json"), manifest);
    // A parse option makes Mokly give esbuild the flag of the import.
    await write(
      path.join(root, "tsconfig.json"),
      '{"compilerOptions":{"strict":true}}',
    );
    await write(path.join(root, "entry.mjs"), 'import "./effect.js";');
    await write(path.join(root, "effect.js"), "globalThis.effectRan = 1;");
    const { generation } = await bundle(nativeParams(root), build);
    assert.equal(
      /globalThis\.effectRan = 1;/.test(generation.compiled.code),
      kept,
    );
  });

test("a deep exports map does not stop the read of the side-effect flag", async (context) => {
  const root = await nativeRoot(context);
  const depth = 20_000;
  await write(
    path.join(root, "package.json"),
    `{"exports":${'{"a":'.repeat(depth)}1${"}".repeat(depth)},"sideEffects":false}`,
  );
  assert.equal(
    await new PackageScope().sideEffects(path.join(root, "index.js")),
    false,
  );
});

for (const [name, end] of [
  ["a carriage return", "\r"],
  ["U+2028", "\u2028"],
  ["U+2029", "\u2029"],
] as const)
  test(`a tsconfig counts the parse options after a comment that ends at ${name}`, async (context) => {
    const root = await nativeRoot(context);
    await write(
      path.join(root, "tsconfig.json"),
      `{// comment${end}"compilerOptions":{"strict":true}\n}`,
    );
    assert.equal(
      await new PackageScope().parseSettings(path.join(root, "entry.ts")),
      true,
    );
  });
