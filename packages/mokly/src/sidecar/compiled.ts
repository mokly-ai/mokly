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
import type { RestoredBundle } from "../generated/sidecar/RestoredBundle.js";

import type { Generation } from "./bundle.js";
import { currentFileInputs, everyInput } from "./file-digests.js";
import { sideRequire } from "./importer-resolution.js";
import { OutsideRootsError } from "./module-path-errors.js";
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
import { storybookLinksCurrent } from "./storybook-links.js";
import { currentTemplates } from "./template-evidence.js";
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

/** What one request adds to the reply beside the retained compilation. */
export interface ReplyExtras {
  /** Whether the request answers from an earlier compile. */
  reused: boolean;
  /** Only a new compile has a plan. */
  plan?: ResolutionPlan | undefined;
  readStates?: Record<string, string> | undefined;
}

export function bundleResult(
  generation: Generation,
  { plan, readStates, reused }: ReplyExtras,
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
    reused,
  };
  checkSize(generation.params, result, undefined, encoding);
  return result;
}

/** The short form of a result that reuses the unchanged compilation of a restored generation. */
export function restoredResult(
  source: Generation,
  { generation, readStates }: BundleResult,
): RestoredBundle {
  return {
    generation,
    restoredGeneration: source.id,
    ...(readStates ? { readStates } : {}),
  };
}

/** The input that differed in the last reuse check of this process. */
let lastFailedInput: string | undefined;

/** A live compilation can serve another evaluation only while its consumed inputs agree. */
export async function reuse(
  generations: Iterable<Generation>,
  params: BundleParams,
  capture: BundleCapture = "full",
  selected?: (source: Generation, readStates: Record<string, string>) => void,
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
    const states = new Map<string, string>();
    const current =
      (await storybookSetupsCurrent(
        paths.sourceRoot,
        generation.compiled.vite?.storybookSetups ?? {},
      ).catch(() => false)) &&
      (await storybookLinksCurrent(
        paths.sourceRoot,
        generation.compiled.vite,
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
        states,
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
      (await currentTemplates(generation.compiled)) &&
      (generation.compiled.reuseEvidence.complete
        ? currentEvidence(generation.compiled.reuseEvidence)
        : !Object.keys(generation.compiled.reuseEvidence.inputs).length ||
          new PhysicalInputReader().markedCurrent(
            generation.compiled.reuseEvidence,
          ));
    if (current) {
      selected?.(generation, moduleStates(generation, paths, states));
      return generation.id ===
        generationId(generation.compiled.identity, params.evaluation)
        ? generation
        : restore(params, generation.compiled, generation.modules);
    }
  }
}

/** The checked `states` of the files that the compile read, by their logical names. */
function moduleStates(
  { compiled, modules }: Generation,
  paths: ModulePaths,
  states: ReadonlyMap<string, string>,
): Record<string, string> {
  const names = new Set(modules.map((module) => module.path));
  if (compiled.vite)
    for (const name of Object.keys(compiled.metadataInputs)) names.add(name);
  const named: Record<string, string> = {};
  for (const [file, state] of states) {
    const name = knownName(paths, file);
    if (name !== undefined && names.has(name)) named[name] = state;
  }
  return named;
}

/** The logical name of a file, or none for an input outside every root, such as a setting. */
function knownName(paths: ModulePaths, file: string): string | undefined {
  try {
    return paths.name(file);
  } catch (error) {
    if (error instanceof OutsideRootsError) return undefined;
    throw error;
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
