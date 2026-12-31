import type { build } from "esbuild";

import type { BundleCapture } from "../generated/sidecar/BundleCapture.js";
import type { ResolutionPlan } from "../generated/sidecar/ResolutionPlan.js";

import type { Bundled, Generation } from "./bundle.js";
import type { CaptureDurability } from "./capture-durability.js";
import { CompileSources } from "./compile-sources.js";
import { metadataRuntime } from "./metadata-proof.js";
import type { ResolutionEvidence } from "./resolution-evidence.js";
import type { ServeEditImports } from "./serve-edit-imports.js";
import type { PreviewProbe } from "./storybook-folders.js";
import type { StorybookMainCache } from "./storybook-main.js";

const retained = new WeakMap<Generation, CompileSources>();
const retainedSourceLimit = 32 * 1024 * 1024;

/** The capture state that the compile attempts of one bundle share. */
export interface BundleCaptureState {
  started: bigint;
  mode: BundleCapture;
  sources: CompileSources;
  durability?: CaptureDurability | undefined;
  evidence?: ResolutionEvidence;
  previews?: PreviewProbe;
  mains?: StorybookMainCache;
  plan?: ResolutionPlan;
  editImports?: ServeEditImports;
  guardedCompile?: typeof build | undefined;
}

/** Keep the same inputs across both native and planned compile attempts. */
export function startCapture(
  mode: BundleCapture,
  durability?: CaptureDurability,
  guardedCompile?: typeof build,
): BundleCaptureState {
  return {
    started: metadataRuntime.now(),
    mode,
    sources: new CompileSources(undefined, true),
    guardedCompile,
    ...(mode === "full" ? { durability } : {}),
  };
}

export function retainBundleSources(
  bundle: Bundled,
  capture: BundleCaptureState,
): Bundled {
  retainCompileSources(bundle.generation, capture.sources);
  return bundle;
}

export function retainCompileSources(
  generation: Generation,
  sources: CompileSources,
): void {
  if (sources.bytes <= retainedSourceLimit) retained.set(generation, sources);
}

export function liveSources(generation: Generation): CompileSources {
  return new CompileSources(retained.get(generation));
}
