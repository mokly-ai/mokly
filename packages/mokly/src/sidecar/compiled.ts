import { createHash } from "node:crypto";
import { createRequire, isBuiltin } from "node:module";
import path from "node:path";

import { AuthoringRuntime } from "../authoring/runtime.js";
import type { BundleCapture } from "../generated/sidecar/BundleCapture.js";
import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { BundleResult } from "../generated/sidecar/BundleResult.js";
import type { CompiledGeneration } from "../generated/sidecar/CompiledGeneration.js";
import type { Module } from "../generated/sidecar/Module.js";
import type { ResolutionPlan } from "../generated/sidecar/ResolutionPlan.js";

import type { Generation } from "./bundle.js";
import { currentFileInputs, everyInput } from "./file-digests.js";
import { sideRequire } from "./importer-resolution.js";
import { ModulePaths } from "./module-paths.js";
import {
  currentEvidence,
  markedEvidence,
  PhysicalInputReader,
} from "./physical-input-reader.js";
import { checkRecipeSize } from "./recipe-size.js";
import { RegistryBridge } from "./registry-bridge.js";
import { directoryFiles } from "./resolution-inputs.js";
import { StoryComponents } from "./story-components.js";
import { previewModules, previewsCurrent } from "./storybook-folders.js";
import { toolchainIdentity } from "./toolchain.js";
import { storybookSetupsCurrent } from "./vite-project-config.js";
import { setupCandidate } from "./vite-setup-input.js";
import { currentViteToolchain } from "./vite-toolchain.js";

/**
 * The generation id: the compilation identity `bundle` hashes, plus the core's
 * evaluation digest of the resolved configuration and CSS Modules. The real
 * source root is part of the identity, so equal head and base sources still
 * get separate generations; the binary keys each fragment by this id.
 */
export function generationId(
  identity: string,
  evaluation: string | undefined,
): string {
  return createHash("sha256")
    .update(identity)
    .update(JSON.stringify(evaluation ?? null))
    .digest("hex");
}

/** Retain compiled code while giving every evaluation its own maps and registrations. */
export function restore(
  params: BundleParams,
  compiled: CompiledGeneration,
  modules: Module[],
  id = generationId(compiled.identity, params.evaluation),
): Generation {
  const file = path.resolve(
    params.sourceRoot,
    params.configurationDirectory,
    "package.json",
  );
  const native = createRequire(file);
  let fallback: NodeJS.Require | undefined;
  const resolve = (
    name: string,
    options?: Parameters<NodeJS.RequireResolve>[1],
  ) => {
    if (compiled.peers[name] === null)
      throw Object.assign(
        new Error(
          `could not resolve ${name} under the selected dependency policy`,
        ),
        { code: "MODULE_NOT_FOUND" },
      );
    if (compiled.peers[name] !== undefined) return compiled.peers[name]!;
    if (isBuiltin(name)) return native.resolve(name, options);
    if (!fallback) {
      const paths = ModulePaths.createSync(params);
      for (const [, file] of previewModules(compiled.storybookPreviews))
        paths.addConfigured(file);
      fallback = sideRequire(paths, file);
    }
    return fallback.resolve(name, options);
  };
  const require = ((name: string) => native(resolve(name))) as NodeJS.Require;
  Object.assign(require, native);
  require.resolve = Object.assign(
    (name: string, options?: Parameters<NodeJS.RequireResolve>[1]) =>
      resolve(name, options),
    { paths: native.resolve.paths },
  );
  const registrations = new RegistryBridge();
  return {
    id,
    params,
    modules,
    compiled,
    code: compiled.code,
    runtimeKey: compiled.runtimeKey,
    dependencyRoots: compiled.dependencyRoots,
    cssModules: new Set(compiled.cssModules),
    sources: new Map(Object.entries(compiled.sources)),
    runtime: new AuthoringRuntime(),
    graphs: new Map(),
    entryGraphs: new Map(
      compiled.vite?.folderGraphs?.flatMap(({ folder, roots }) =>
        roots.map((root) => [root, folder] as const),
      ),
    ),
    handles: new Map(),
    registrations,
    savedSlots: new Map(),
    stories: new Map(),
    storyComponents: new StoryComponents(registrations),
    require,
  };
}

/** What a fresh compile adds to the reply. A retained compilation has none of it. */
export interface CompileExtras {
  plan?: ResolutionPlan | undefined;
  readStates?: Record<string, string>;
}

export function bundleResult(
  generation: Generation,
  { plan, readStates }: CompileExtras = {},
  encoding?: Map<object, string>,
  checkSize = checkRecipeSize,
): BundleResult {
  const result: BundleResult = {
    ...(plan ? { plan } : {}),
    ...(readStates ? { readStates } : {}),
    generation: generation.id,
    unmappedDependencyDirectories:
      generation.compiled.unmappedDependencyDirectories ?? [],
    modules: generation.modules,
    compiled: generation.compiled,
  };
  checkSize(generation.params, result, undefined, encoding);
  return result;
}

/** The input that differed in the last reuse check of this process. */
let lastFailedInput: string | undefined;

/** A live compilation can serve another evaluation only while its consumed inputs agree. */
export async function reuse(
  generations: Iterable<Generation>,
  params: BundleParams,
  capture: BundleCapture = "full",
  selected?: (source: Generation) => void,
): Promise<Generation | undefined> {
  if (params.vite && capture === "full") return;
  const paths = await ModulePaths.create(params);
  params = { ...params, sourceRoot: paths.sourceRoot };
  const settings = (value: BundleParams) =>
    JSON.stringify({ ...value, evaluation: undefined });
  const toolchain = await (params.vite
    ? currentViteToolchain(params)
    : toolchainIdentity());
  const candidates = [...generations];
  const captured = candidates.filter(
    ({ compiled: { reuseEvidence } }) =>
      reuseEvidence.complete && reuseEvidence.uncaptured === undefined,
  );
  const uncaptured =
    capture === "serveEdit"
      ? candidates.filter(({ compiled: { reuseEvidence } }) =>
          markedEvidence(reuseEvidence),
        )
      : [];
  const peers = candidates.filter(
    (generation) => settings(generation.params) === settings(params),
  );
  for (const generation of [...captured, ...uncaptured]) {
    if (
      !toolchain ||
      generation.compiled.toolchain !== toolchain ||
      settings(generation.params) !== settings(params) ||
      JSON.stringify(generation.dependencyRoots) !==
        JSON.stringify(paths.dependencyRoots)
    )
      continue;
    const current =
      (await storybookSetupsCurrent(
        paths.sourceRoot,
        generation.compiled.vite?.storybookSetups ?? {},
      ).catch(() => false)) &&
      (!params.storiesFiles.length ||
        (generation.compiled.storybookPreviews !== undefined &&
          (await previewsCurrent(
            paths.sourceRoot,
            generation.compiled.storybookPreviews,
          ).catch(() => false)))) &&
      (await currentFileInputs(
        generation.compiled.inputs,
        likelyChanged(generation, peers),
        (file) => (lastFailedInput = file),
      )) &&
      (await everyInput(
        generation.compiled.vite?.envInputs ?? [],
        async ({ file, name, digest }) =>
          file === null || (await setupCandidate(name, file)).digest === digest,
      )) &&
      (await everyInput(
        Object.entries(generation.compiled.inputDirectories),
        async ([directory, names]) =>
          JSON.stringify(await directoryFiles(directory)) ===
          JSON.stringify(names),
      )) &&
      (generation.compiled.reuseEvidence.complete
        ? currentEvidence(generation.compiled.reuseEvidence)
        : !Object.keys(generation.compiled.reuseEvidence.inputs).length ||
          new PhysicalInputReader().markedCurrent(
            generation.compiled.reuseEvidence,
          ));
    if (current) {
      selected?.(generation);
      return generation.id ===
        generationId(generation.compiled.identity, params.evaluation)
        ? generation
        : restore(params, generation.compiled, generation.modules);
    }
  }
}

/**
 * Inputs that an edit most likely changed: the input that failed the last check,
 * then each input whose digest differs from another held generation of equal settings.
 */
function likelyChanged(
  generation: Generation,
  peers: readonly Generation[],
): string[] {
  const inputs = generation.compiled.inputs;
  const differing = Object.keys(inputs).filter((file) =>
    peers.some(
      (peer) =>
        peer !== generation &&
        (peer.compiled.inputs[file] ?? null) !== inputs[file],
    ),
  );
  return lastFailedInput === undefined
    ? differing
    : [lastFailedInput, ...differing];
}
