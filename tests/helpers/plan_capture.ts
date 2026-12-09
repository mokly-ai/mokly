import assert from "node:assert/strict";
import path from "node:path";
import type { TestContext } from "node:test";

import { build } from "esbuild";

import type { BundleParams } from "../../packages/mokly/src/generated/sidecar/BundleParams.js";
import type { ResolutionPlan } from "../../packages/mokly/src/generated/sidecar/ResolutionPlan.js";
import { bundle } from "../../packages/mokly/src/sidecar/bundle.js";
import { CaptureDurability } from "../../packages/mokly/src/sidecar/capture-durability.js";
import { captureRuntime } from "../../packages/mokly/src/sidecar/capture-runtime.js";
import type { CaptureStat } from "../../packages/mokly/src/sidecar/capture-runtime.js";

import { matureMetadata } from "./mature_metadata.js";
import { nativeParams, nativeRoot, write } from "./native_resolution.js";

/** Isolate shared ancestor stamps while retaining real reads inside the fixture. */
export function planCapture(root: string): CaptureDurability {
  const ancestors = new Map<string, CaptureStat>();
  for (let parent = path.dirname(root); ; parent = path.dirname(parent)) {
    ancestors.set(parent, captureRuntime.lstat(parent));
    if (path.dirname(parent) === parent) break;
  }
  const now = BigInt(Date.now() + 10_000) * 1_000_000n;
  const capture = new CaptureDurability(
    { volumes: [] },
    {
      ...captureRuntime,
      platform: "linux",
      now: () => now,
      filesystem: () => 0xef53n,
      lstat: (file) => ancestors.get(file) ?? captureRuntime.lstat(file),
      stat: (file) => ancestors.get(file) ?? captureRuntime.stat(file),
    },
  );
  // Physical input reads bypass the capture runtime when they supply stamps.
  const observe = capture.observe.bind(capture);
  capture.observe = (file, stat, follow, metadata) =>
    observe(file, ancestors.get(file) ?? stat, follow, metadata);
  return capture;
}

/**
 * The plan that the core keeps from a captured compile of these parameters,
 * which a Serve edit request sends back.
 */
export async function editPlan(
  params: BundleParams,
  root: string,
): Promise<ResolutionPlan> {
  const captured = await bundle(params, build, undefined, planCapture(root));
  assert.ok(captured.result.plan, "the captured compile must return its plan");
  return captured.result.plan;
}

/**
 * A mature fixture whose entry imports the extensionless "./screen", which
 * esbuild resolves itself in a guarded attempt. It gives the root, the bundle
 * parameters, and the edit plan of the fixture.
 */
export async function guardedFixture(context: TestContext) {
  matureMetadata(context);
  const root = await nativeRoot(context);
  await write(path.join(root, "screen.js"), 'export const label = "one";');
  await write(
    path.join(root, "entry.mjs"),
    'export { label } from "./screen";',
  );
  const params = nativeParams(root);
  return { root, params, plan: await editPlan(params, root) };
}
