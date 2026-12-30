import { pathToFileURL } from "node:url";

import type * as React from "react";
import type * as ViteRunner from "vite/module-runner";

import { reviewMaterialKey } from "../authoring/data.js";
import { createAuthoring } from "../authoring/definitions.js";
import { AuthoringRuntime } from "../authoring/runtime.js";
import type { ViteFolderGraph } from "../generated/sidecar/ViteFolderGraph.js";
import type { ViteRecipe } from "../generated/sidecar/ViteRecipe.js";

import type { BundleExports } from "./bundle-exports.js";
import type { Generation } from "./bundle.js";
import { cssModulePrefix } from "./css-modules.js";
import { SidecarError, detail } from "./errors.js";
import { inside, logical } from "./path-scope.js";
import type { DeclaringExports } from "./registry-paths.js";
import { registerNextFont } from "./registry-styles.js";
import { StoryUses } from "./story-use.js";
import { viteEvaluationFailure } from "./vite-errors.js";
import { retainViteNodeInputs } from "./vite-node-peers.js";
import { replayViteRenderers } from "./vite-renderer.js";
import { candidateLocation } from "./vite-setup-input.js";
import {
  fetchKey,
  viteEntry,
  viteFile,
  viteId,
  viteModuleName,
  viteName,
  ViteVirtualImporters,
} from "./vite-urls.js";

const pending = new WeakMap<Generation, Promise<void>>();

/** Evaluate once from immutable fetches, after the core installs every class map. */
export async function evaluateVite(generation: Generation): Promise<void> {
  if (!generation.compiled.vite || generation.exports) return;
  let evaluation = pending.get(generation);
  if (!evaluation) {
    const sourceRoot = candidateLocation(generation.params.sourceRoot);
    retainViteNodeInputs(generation, sourceRoot);
    evaluation = replay(generation, sourceRoot);
    pending.set(generation, evaluation);
  }
  await evaluation;
}

async function replay(
  generation: Generation,
  sourceRoot: string,
): Promise<void> {
  const recipe = generation.compiled.vite!;
  const names = {
    name(file: string) {
      const index = generation.dependencyRoots.findIndex((root) =>
        inside(root, file),
      );
      if (index >= 0)
        return `node_modules/${index ? `.mokly-roots/${index}/` : ""}${logical(generation.dependencyRoots[index]!, file)}`;
      if (inside(sourceRoot, file)) return logical(sourceRoot, file);
      throw new Error("module is outside sourceRoot");
    },
  };
  let runner: typeof ViteRunner;
  try {
    const runnerPath = generation.require.resolve("vite/module-runner");
    runner = await import(pathToFileURL(runnerPath).href);
  } catch (error) {
    throw evaluationFailure(error, generation, names);
  }
  let react: typeof React | undefined;
  try {
    react = generation.require("react");
  } catch {
    /* Page-only consumers need no React. */
  }
  generation.runtime = new AuthoringRuntime(react);
  const graphs = recipe.folderGraphs ?? [];
  if (!graphs.length) {
    generation.exports = await replayGraph(
      generation,
      recipe,
      runner,
      names,
      generation.runtime,
      "",
    );
    return;
  }
  const entries: BundleExports["entries"] = {};
  const stories: BundleExports["stories"] = {};
  const previews: NonNullable<BundleExports["previews"]> = {};
  for (const graph of graphs) {
    const runtime = new AuthoringRuntime(react);
    const exports = await replayGraph(
      generation,
      {
        ...recipe,
        modules: graph.fetches,
        declaredExports: graph.declaredExports,
      },
      runner,
      names,
      runtime,
      graph.folder,
      graph.renderers,
    );
    generation.registrations.imports(
      graph.folder,
      graph.importResolutions ?? [],
    );
    generation.graphs.set(graph.folder, { runtime, exports });
    Object.assign(entries, exports.entries);
    Object.assign(stories, exports.stories);
    Object.assign(previews, exports.previews);
  }
  generation.exports = { entries, stories, previews };
}

async function replayGraph(
  generation: Generation,
  recipe: ViteRecipe,
  vite: typeof ViteRunner,
  names: { name(file: string): string },
  authoring: AuthoringRuntime,
  folder: string,
  rendererStates?: ViteFolderGraph["renderers"],
): Promise<BundleExports> {
  const origins = new WeakMap<object, { id: string; importer?: string }>();
  const atModule = (error: unknown, id: string): unknown => {
    if (error instanceof SidecarError || viteId(id) === viteEntry) return error;
    const failure = errorObject(error) ? error : new Error(detail(error));
    const origin = origins.get(failure);
    if (!origin) origins.set(failure, { id });
    // The error passes each importer in turn, so the first file is the nearest.
    else if (!origin.importer && !viteFile(origin.id) && viteFile(id))
      origin.importer = id;
    return failure;
  };
  try {
    const {
      ESModulesEvaluator,
      ModuleRunner,
      ssrExportAllKey,
      ssrExportNameKey,
      ssrModuleExportsKey,
    } = vite;
    const styleAdapters = generation.registrations.styleAdapters(folder);
    const maps =
      generation.viteGraphMaps?.[folder]?.classMaps ?? generation.maps;
    const namedExports =
      generation.viteGraphMaps?.[folder]?.namedExports ??
      generation.viteNamedExports;
    const runtime = {
      authoring: (source?: string, definingModule?: string) => ({
        ...createAuthoring(authoring, source, definingModule),
        reviewMaterialKey,
      }),
      css: (file: string) => maps![file],
      callSiteFile: (fileName: string) => fileName,
      storyUses: new StoryUses(generation, { runtime: authoring, folder }),
      style: (name: keyof typeof styleAdapters, adapter: unknown) => {
        styleAdapters[name] = adapter;
      },
      nextFont: (css: string) => registerNextFont(styleAdapters, css),
    };
    const classes = new Map<string, Record<string, string>>();
    const cssNamespaces = new Map<unknown, Record<string, string>>();
    for (const file of generation.cssModules) {
      const bindings = namedExports?.[file] ?? {};
      classes.set(generation.runtimeKey + cssModulePrefix + file, bindings);
      cssNamespaces.set(bindings, bindings);
    }
    const base = new ESModulesEvaluator();
    const namespaces = new Map<string, DeclaringExports>();
    const declaredExports = recipe.declaredExports ?? {};
    generation.registrations.useModules(folder, namespaces);
    const evaluator: ViteRunner.ModuleEvaluator = {
      startOffset: base.startOffset,
      async runInlinedModule(context, code, module) {
        const exportAll = context[ssrExportAllKey];
        context[ssrExportAllKey] = (source: unknown) => {
          const bindings = cssNamespaces.get(source);
          if (!bindings) return exportAll(source);
          // The runner treats __esModule as an interop marker in export *.
          for (const [name, value] of Object.entries(bindings))
            context[ssrExportNameKey](name, () => value);
        };
        try {
          await base.runInlinedModule(context, code);
          const namesOfExports = declaredExports[module.id];
          if (namesOfExports)
            namespaces.set(viteModuleName(names, module.id), {
              namespace: context[ssrModuleExportsKey],
              names: namesOfExports,
            });
        } catch (error) {
          throw atModule(error, module.id);
        }
      },

      async runExternalModule(file) {
        if (file === generation.runtimeKey) return { default: runtime };
        if (classes.has(file)) return classes.get(file);
        try {
          return await base.runExternalModule(file);
        } catch (error) {
          throw atModule(error, file);
        }
      },
    };
    const virtualImporters = new ViteVirtualImporters();
    for (const { result, importer } of recipe.modules)
      virtualImporters.record(result, importer);
    const records = new Map(
      recipe.modules.map((record) => [
        fetchKey(record.url, record.importer),
        record.result,
      ]),
    );
    const runner = new ModuleRunner(
      {
        hmr: false,
        sourcemapInterceptor: false,
        transport: {
          async invoke(payload) {
            const invocation: unknown =
              payload.type === "custom" ? payload.data : undefined;
            if (
              !invocation ||
              typeof invocation !== "object" ||
              !("name" in invocation)
            )
              throw new SidecarError(
                "bundle-failed",
                "Vite replay: unknown invocation",
              );
            if (invocation.name === "getBuiltins")
              return { result: recipe.builtins ?? [] };
            const args = "data" in invocation ? invocation.data : undefined;
            if (
              invocation.name !== "fetchModule" ||
              !Array.isArray(args) ||
              typeof args[0] !== "string" ||
              (args[1] !== undefined && typeof args[1] !== "string")
            )
              throw new SidecarError(
                "bundle-failed",
                "Vite replay: unknown module request",
              );
            const result = records.get(fetchKey(args[0], args[1]));
            if (!result) {
              const id = args[1] ?? args[0];
              throw new SidecarError(
                "bundle-failed",
                `${viteName(names, id, virtualImporters.file(id))}: Vite recipe has no recorded module fetch`,
              );
            }
            return {
              result:
                "code" in result
                  ? { ...result, invalidate: false }
                  : { ...result },
            };
          },
        },
      },
      evaluator,
    );
    const exports = await runner.import<BundleExports>(recipe.entry);
    if (!rendererStates) return exports;
    const renderers = await replayViteRenderers(
      generation.params,
      exports,
      rendererStates,
    );
    return { ...exports, renderers };
  } catch (error) {
    const origin = errorObject(error) ? origins.get(error) : undefined;
    throw evaluationFailure(
      error,
      generation,
      names,
      origin && viteName(names, origin.id, origin.importer),
    );
  }
}

function evaluationFailure(
  error: unknown,
  { compiled, dependencyRoots, params }: Generation,
  names: { name(file: string): string },
  module?: string,
): SidecarError {
  const { sourceRoot, repositoryRoots } = params;
  const paths = { ...names, sourceRoot, dependencyRoots, repositoryRoots };
  return viteEvaluationFailure(error, paths, compiled.vite!.version, module);
}

function errorObject(error: unknown): error is object {
  return (
    (typeof error === "object" && error !== null) || typeof error === "function"
  );
}
