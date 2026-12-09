import { createHash } from "node:crypto";

import type { Module } from "../generated/sidecar/Module.js";
import type { ViteFetchResult } from "../generated/sidecar/ViteFetchResult.js";
import type { ViteModuleFetch } from "../generated/sidecar/ViteModuleFetch.js";
import type { ViteRecipe } from "../generated/sidecar/ViteRecipe.js";
import type { ViteRendererState } from "../generated/sidecar/ViteRendererState.js";

import { SidecarError } from "./errors.js";
import type { ModulePaths } from "./module-paths.js";
import { viteAssetFile } from "./vite-assets.js";
import type { DeferredRenderer, ViteFetch, ViteImports } from "./vite-fetch.js";
import { fetchKey, viteFile, viteImporter } from "./vite-urls.js";

function recordsAndEdges() {
  return {
    records: new Map<string, ViteModuleFetch>(),
    children: new Map<string, string[]>(),
  };
}

type RecordsAndEdges = ReturnType<typeof recordsAndEdges>;

/** Walk `url` from `importer`, and keep each new fetch and edge in `staged`. */
type Walk = (
  url: string,
  importer: string,
  staged: RecordsAndEdges,
) => Promise<string>;

/** A walked deferred renderer: its module and its branch, or its failure. */
type RendererWalk =
  | { status: "ready"; id: string; branch: RecordsAndEdges }
  | { status: "failed"; message: string };

/**
 * Walk one deferred renderer import with its own staged fetches and edges,
 * which share the completed records of the graph. Return them only when the
 * renderer compiles, so no fetch of a failed renderer reaches the graph or the
 * walk of another renderer.
 */
async function walkRenderer(
  walk: Walk,
  { url, importer }: DeferredRenderer,
): Promise<RendererWalk> {
  const branch = recordsAndEdges();
  try {
    return { status: "ready", id: await walk(url, importer, branch), branch };
  } catch (error) {
    if (!(error instanceof SidecarError) || error.code !== "bundle-failed")
      throw error;
    return { status: "failed", message: error.message };
  }
}

/**
 * Record all fetches before any evaluation, including uncalled dynamic imports.
 * Walk each deferred renderer import after the other imports, and give each its
 * state by its renderer module.
 */
export async function walkVite(
  entry: string,
  fetch: ViteFetch,
  imports: ReadonlyMap<string, ViteImports>,
  version: string,
) {
  const graph = recordsAndEdges();
  const keyOf = (result: ViteFetchResult) =>
    "id" in result ? result.id : result.externalize;
  const walk = async (
    url: string,
    importer?: string,
    staged = graph,
  ): Promise<string> => {
    const key = fetchKey(url, importer);
    const existing = graph.records.get(key) ?? staged.records.get(key);
    if (existing) return keyOf(existing.result);
    const result = await fetch(url, importer);
    staged.records.set(key, { url, importer: importer ?? null, result });
    const id = keyOf(result);
    if (graph.children.has(id) || staged.children.has(id)) return id;
    const edges: string[] = [];
    staged.children.set(id, edges);
    if ("code" in result) {
      const parent = viteImporter(result);
      for (const dependency of imports.get(id)?.deps ?? [])
        edges.push(await walk(dependency, parent, staged));
    }
    return id;
  };
  const root = await walk(entry);
  const renderers: Record<string, ViteRendererState> = {};
  for (const deferred of imports.get(root)?.renderers ?? []) {
    const walked = await walkRenderer(walk, deferred);
    if (walked.status === "failed") {
      renderers[deferred.name] = { status: "failed", message: walked.message };
      continue;
    }
    for (const [key, record] of walked.branch.records)
      graph.records.set(key, record);
    for (const [module, edges] of walked.branch.children)
      graph.children.set(module, edges);
    graph.children.get(root)!.push(walked.id);
    renderers[deferred.name] = { status: "ready" };
  }
  return {
    recipe: { version, entry, modules: [...graph.records.values()] },
    children: graph.children,
    renderers,
  };
}

/** Query variants share one physical source; virtual imports retain their file edges. */
export function viteGraph(
  recipe: Pick<ViteRecipe, "modules">,
  children: ReadonlyMap<string, string[]>,
  paths: ModulePaths,
  files: ReadonlyMap<string, Uint8Array>,
  entryImports: ReadonlyMap<string, string>,
  codeSources?: ReadonlyMap<string, string>,
) {
  const modules = new Map<string, Module>();
  const physical = new Map<string, string>();
  const root = recipe.modules[0]?.result;
  const rootEdges = new Set(root && "id" in root ? children.get(root.id) : []);
  const entryNames = new Map<string, string>();
  const fileOf = (id: string) => {
    const file = viteFile(id);
    return file && files.has(file) ? file : undefined;
  };
  const flatten = (id: string, seen = new Set<string>()): string[] => {
    const file = fileOf(id);
    if (file) return [paths.name(file)];
    if (seen.has(id)) return [];
    seen.add(id);
    return (children.get(id) ?? []).flatMap((child) => flatten(child, seen));
  };
  for (const { result } of recipe.modules) {
    const id = "id" in result ? result.id : result.externalize;
    const file = fileOf(id);
    if (!file) continue;
    const name = paths.name(file);
    if (rootEdges.has(id)) entryNames.set(id, name);
    const edges = (children.get(id) ?? []).flatMap((child) => flatten(child));
    const replacement = "code" in result ? codeSources?.get(file) : undefined;
    const bytes =
      replacement === undefined ? undefined : files.get(replacement);
    if (replacement && bytes && replacement !== file) {
      const source = paths.name(replacement);
      edges.push(source);
      physical.set(source, replacement);
      if (!modules.has(source))
        modules.set(source, {
          path: source,
          digest: createHash("sha256").update(bytes).digest("hex"),
          imports: [],
        });
    }
    const prior = modules.get(name);
    const importedAsset =
      prior?.importedAsset || ("code" in result && viteAssetFile(id) === file);
    physical.set(name, file);
    modules.set(name, {
      path: name,
      digest: createHash("sha256").update(files.get(file)!).digest("hex"),
      imports: [...new Set([...(prior?.imports ?? []), ...edges])],
      ...(importedAsset && { importedAsset: true }),
    });
  }
  const entryModules = new Map<string, string>();
  for (const [specifier, id] of entryImports) {
    const name = entryNames.get(id);
    if (name !== undefined) entryModules.set(specifier, name);
  }
  return {
    modules: [...modules.values()].sort((a, b) =>
      a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
    ),
    physical,
    entryModules,
  };
}
