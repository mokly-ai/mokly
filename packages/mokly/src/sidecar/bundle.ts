import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";

import type { build, BuildResult } from "esbuild";

import type { AuthoringRuntime } from "../authoring/runtime.js";
import type { BundleCapture } from "../generated/sidecar/BundleCapture.js";
import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { BundleResult } from "../generated/sidecar/BundleResult.js";
import type { CompiledGeneration } from "../generated/sidecar/CompiledGeneration.js";
import type { CssModulesParams } from "../generated/sidecar/CssModulesParams.js";
import type { Definitions } from "../generated/sidecar/Definitions.js";
import type { EntryBinding } from "../generated/sidecar/EntryBinding.js";
import type { Module } from "../generated/sidecar/Module.js";

import { BaseCopies } from "./base-copies.js";
import { retainBundleSources, startCapture } from "./bundle-capture.js";
import type { BundleCaptureState } from "./bundle-capture.js";
import { entryModule } from "./bundle-entry.js";
import { bundleFailure } from "./bundle-errors.js";
import type { BundleSources } from "./bundle-errors.js";
import type { BundleExports, EvaluatedGraph } from "./bundle-exports.js";
import { bundleOptions } from "./bundle-options.js";
import { bundleRecipe } from "./bundle-recipe.js";
import type { CaptureDurability } from "./capture-durability.js";
import { unmeasured } from "./measurements.js";
import type { Measurements } from "./measurements.js";
import { ModulePaths } from "./module-paths.js";
import { planNative, type NativeOutcome } from "./native-plan.js";
import { nativeResolveFilter } from "./native-resolution.js";
import type { Resolution } from "./native-resolution.js";
import { consumerRequire } from "./paths.js";
import { PlannedRelative } from "./planned-relative.js";
import type { RegistryBridge } from "./registry-bridge.js";
import { ResolutionEvidence } from "./resolution-evidence.js";
import { PlanLookup } from "./resolution-plan.js";
import { ServeEditImports } from "./serve-edit-imports.js";
import type { StoryComponents } from "./story-components.js";
import type { StoredStory } from "./story-reader.js";

export interface Generation {
  modules: Module[];
  compiled: CompiledGeneration;
  id: string;
  params: BundleParams;
  dependencyRoots: string[];
  code: string;
  runtimeKey: string;
  bindings?: Record<string, EntryBinding>;
  maps?: Record<string, Record<string, string>>;
  viteNamedExports?: Generation["maps"];
  viteGraphMaps?: CssModulesParams["folderGraphs"];
  cssModules: Set<string>;
  runtime: AuthoringRuntime;
  graphs: Map<string, EvaluatedGraph>;
  entryGraphs: Map<string, string>;
  exports?: BundleExports;
  definitions?: Definitions;
  handles: Map<string, object>;
  registrations: RegistryBridge;
  savedSlots: Map<string, unknown>;
  sources: Map<string, string>;
  stories: Map<string, StoredStory>;
  storyComponents: StoryComponents;
  require: NodeJS.Require;
}

export interface Bundled {
  generation: Generation;
  result: BundleResult;
}

/**
 * Compile directly from a requested edit plan, or start with native resolution.
 * A native result that a resolve callback could not reproduce compiles again
 * from its plan. A failed native compile compiles again on the full path.
 * `guardedCompile`, when given, runs only the guarded attempt of an edit plan.
 */
export async function bundle(
  params: BundleParams,
  compile: typeof build,
  measurements: Measurements = unmeasured,
  durability?: CaptureDurability,
  captureMode: BundleCapture = "full",
  requestedPlan?: BundleResult["plan"],
  guardedCompile?: typeof build,
): Promise<Bundled> {
  const capture = startCapture(captureMode, durability, guardedCompile);
  if (captureMode === "serveEdit" && requestedPlan)
    return bundleAttempt(
      params,
      compile,
      measurements,
      {
        mode: "planned",
        plan: new PlanLookup(requestedPlan),
      },
      capture,
    );
  const native = await bundleAttempt(
    params,
    compile,
    measurements,
    { mode: "native" },
    capture,
  );
  if ("generation" in native) return native;
  return bundleAttempt(
    params,
    compile,
    measurements,
    native.plan
      ? { mode: "planned", plan: new PlanLookup(native.plan) }
      : { mode: "full" },
    capture,
    true,
  );
}

/** One compile attempt; a native attempt reports a plan instead of failing. */
export async function bundleWith(
  params: BundleParams,
  compile: typeof build,
  measurements: Measurements,
  resolution: { mode: "native" },
): Promise<Bundled | NativeOutcome>;
export async function bundleWith(
  params: BundleParams,
  compile: typeof build,
  measurements: Measurements,
  resolution: Exclude<Resolution, { mode: "native" }>,
): Promise<Bundled>;
export async function bundleWith(
  params: BundleParams,
  compile: typeof build,
  measurements: Measurements,
  resolution: Resolution,
): Promise<Bundled | NativeOutcome> {
  return bundleAttempt(
    params,
    compile,
    measurements,
    resolution,
    startCapture("full"),
  );
}

async function bundleAttempt(
  params: BundleParams,
  compile: typeof build,
  measurements: Measurements,
  resolution: Exclude<Resolution, { mode: "native" }>,
  capture: BundleCaptureState,
  completePlan?: boolean,
): Promise<Bundled>;
async function bundleAttempt(
  params: BundleParams,
  compile: typeof build,
  measurements: Measurements,
  resolution: Resolution,
  capture: BundleCaptureState,
  completePlan?: boolean,
): Promise<Bundled | NativeOutcome>;
async function bundleAttempt(
  params: BundleParams,
  compile: typeof build,
  measurements: Measurements,
  resolution: Resolution,
  capture: BundleCaptureState,
  completePlan = false,
): Promise<Bundled | NativeOutcome> {
  const { sources } = capture;
  const known: BundleSources = {
    origins: new Map(),
    edits: new Map(),
    reads: sources.reads,
  };
  try {
    if (!capture.evidence) await capture.durability?.prepare(params);
    const runtimeKey = `mokly:runtime:${randomBytes(24).toString("hex")}`;
    params = { ...params, sourceRoot: await fs.realpath(params.sourceRoot) };
    const paths = await ModulePaths.create(params);
    known.sources = paths;
    if (capture.mode === "full" && !capture.evidence) {
      const evidence = new ResolutionEvidence(
        params,
        paths,
        capture.durability,
      );
      capture.previews = await evidence.prepare();
      capture.evidence = evidence;
    }
    const { evidence } = capture;
    if (capture.mode === "serveEdit")
      capture.editImports ??= new ServeEditImports(
        params,
        paths,
        capture.started,
      );
    const inputs = {
      edits: known.edits,
      files: new Map<string, Uint8Array>(),
      copies: new BaseCopies(),
      cssModules: new Set<string>(),
      states: sources.states,
      sources,
      virtualOrigins: known.origins,
    };
    const { contents, inputPaths, previews, previewProbe } = await entryModule(
      params,
      capture.previews,
    );
    capture.previews = previewProbe;
    const relative =
      capture.mode === "serveEdit" &&
      resolution.mode === "planned" &&
      !completePlan
        ? await PlannedRelative.create(resolution.plan, capture.started).catch(
            () => undefined,
          )
        : undefined;
    const editImports =
      relative && capture.mode === "serveEdit"
        ? new ServeEditImports(params, paths, capture.started)
        : capture.editImports;
    const retryPlanned = () =>
      bundleAttempt(params, compile, measurements, resolution, capture, true);
    const nativeRelatives =
      capture.mode === "serveEdit" && resolution.mode === "native";
    const require = await consumerRequire(
      params,
      paths,
      (capture.mains ??= new Map()),
      [evidence, editImports].flatMap((observer) => observer?.plugin ?? []),
    );
    const options = bundleOptions({
      params,
      paths,
      inputs,
      require,
      runtimeKey,
      resolution,
      contents,
      previews,
      evidence,
      editImports,
      resolveFilters: nativeRelatives
        ? [nativeResolveFilter]
        : relative?.filters,
      handledImports: relative?.handled,
    });
    let compiled: BuildResult<typeof options>;
    try {
      const run = (relative && capture.guardedCompile) || compile;
      compiled = await measurements.run("sidecar.bundle.compile", () =>
        run(options),
      );
    } catch (error) {
      if (resolution.mode === "native") return {};
      if (relative) return retryPlanned();
      throw error;
    }
    if (
      relative &&
      !(await relative.verify(compiled.metafile, paths).catch(() => false))
    )
      return retryPlanned();
    if (resolution.mode === "native") {
      const { metafile } = compiled;
      const plan = await measurements
        .run("sidecar.bundle.classify", () =>
          planNative(metafile, paths, nativeRelatives, evidence?.candidates),
        )
        .catch(() => undefined);
      if (!plan) return {};
      if (capture.mode === "full") capture.plan = plan.plan;
      if (!plan.exact) return { plan: plan.plan };
    }
    const bundled = await bundleRecipe(
      {
        started: capture.started,
        params,
        paths,
        require,
        inputs,
        compiled,
        inputPaths,
        previewProbe,
        runtimeKey,
        evidence,
        editImports,
        plan: capture.plan,
      },
      measurements,
    );
    return retainBundleSources(bundled, capture);
  } catch (error) {
    throw bundleFailure(error, params.sourceRoot, known, sources.states);
  }
}
