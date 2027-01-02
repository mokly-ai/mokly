import path from "node:path";

import type { Generation } from "./bundle.js";
import { detail, SidecarError } from "./errors.js";
import { lateLoads } from "./late-preload-loads.js";
import type { ModulePaths } from "./module-paths.js";
import { partOfFile } from "./part-renderers.js";
import {
  callerless,
  loadedFiles,
  loadsSince,
  mappedPaths,
  nodeModules,
  reached,
  sidePaths,
} from "./vite-node-loads.js";
import { replacedFiles } from "./working-tree-evidence.js";

interface RenderLoads {
  since: number;
  files: Record<string, string>;
}

/** One graph, and the file of each of its modules by graph name. */
interface Graph {
  imports: Map<string, readonly string[]>;
  installed: Map<string, string>;
  /** The files of the modules that each set of roots imports, directly or through others. */
  files: Map<string, string[]>;
}

const graphs = new WeakMap<Generation, Map<string | undefined, Graph>>();
/** The files that Node loaded for each set of roots at the last render. */
const renders = new WeakMap<Generation, Map<string, RenderLoads>>();

/**
 * Add the repository files that Node loaded for the modules of a render to its result. A
 * `require` or an `import()` inside a function runs first in a render, after the core made the
 * key of the document. Node loads a file once in a process, so the record holds the loads of
 * each render before this one too.
 */
export function withRepositoryLoads<T extends object>(
  generation: Generation,
  handle: string,
  result: T,
): T & { repositoryLoads?: Record<string, string> } {
  const repositoryLoads = renderLoads(generation, handle, true);
  return Object.keys(repositoryLoads).length
    ? { ...result, repositoryLoads }
    : result;
}

/** The loads of a render. Only a complete one keeps them for the next render of its modules. */
function renderLoads(
  generation: Generation,
  handle: string,
  complete: boolean,
): Record<string, string> {
  const late = lateLoads(generation.params.sourceRoot);
  const since = generation.compiled.vite && loadsSince();
  if (!since) return late;
  let known = renders.get(generation);
  if (!known) renders.set(generation, (known = new Map()));
  const file = handle.slice(0, handle.lastIndexOf("#"));
  const roots = rootNames(generation, handle, file);
  const key = JSON.stringify([generation.entryGraphs.get(file), roots]);
  const loads = known.get(key);
  if (loads?.since === since) return { ...late, ...loads.files };
  const paths = sidePaths(generation);
  const graph = graphOf(generation, file);
  const files = loadedFiles(paths, moduleFiles(paths, graph, roots), (file) =>
    graph.imports.has(paths.name(file)),
  );
  if (complete) known.set(key, { since, files });
  return { ...late, ...files };
}

/**
 * Run a render of a base. Its failure, a failed story or a thrown error, gets the repository files
 * of its modules, and a file in whose place the base got other code or an error has no digest. The
 * core compares them with the files of the head render before it shows that one in this place.
 */
export async function baseRender<T extends object>(
  paths: ModulePaths,
  generation: Generation,
  handle: string,
  run: () => Promise<T>,
): Promise<T> {
  const loads = () => {
    const file = handle.slice(0, handle.lastIndexOf("#"));
    const graph = graphOf(generation, file);
    const roots = rootNames(generation, handle, file);
    const known = (file: string) => graph.imports.has(paths.name(file));
    return {
      ...replacedLoads(paths, moduleFiles(paths, graph, roots), known),
      ...renderLoads(generation, handle, false),
    };
  };
  let result: T;
  try {
    result = await run();
  } catch (error) {
    throw withLoads(error, loads());
  }
  if (!("reason" in result))
    return withRepositoryLoads(generation, handle, result);
  const repositoryLoads = loads();
  return Object.keys(repositoryLoads).length
    ? { ...result, repositoryLoads }
    : result;
}

/**
 * Rethrow the error of an evaluation. A new process evaluates a base again before it renders, so
 * this error can be the one of each render of the base.
 */
export function failReplay(generation: Generation): (error: unknown) => never {
  return (error) => {
    const paths = mappedPaths(generation);
    if (!paths) throw error;
    const { modules, folderGraphs = [] } = generation.compiled.vite!;
    const fetches = folderGraphs.flatMap(({ fetches }) => fetches);
    const installed = nodeModules(paths, [...modules, ...fetches]);
    const files = [...installed.values()];
    const known = () => false;
    throw withLoads(error, {
      ...lateLoads(generation.params.sourceRoot),
      ...replacedLoads(paths, files, known),
      ...loadedFiles(paths, files, known),
    });
  };
}

/** The files in whose place the base got other code or an error for `files`, without a digest. */
function replacedLoads(
  paths: ModulePaths,
  files: readonly string[],
  known: (file: string) => boolean,
): Record<string, string> {
  const names = replacedFiles(reached(files), callerless(paths, known));
  return Object.fromEntries(names.map((name) => [name, ""]));
}

/** A page can freeze the error that it throws, so the loads belong to a new one. */
function withLoads(error: unknown, loads: Record<string, string>): unknown {
  if (!Object.keys(loads).length) return error;
  const own = error instanceof SidecarError ? error : undefined;
  const code = own?.code ?? "render-failed";
  const failure = new SidecarError(code, detail(error), own?.postcss);
  failure.repositoryLoads = loads;
  return failure;
}

/** The graph names of the modules that a render starts from. */
function rootNames(
  generation: Generation,
  handle: string,
  file: string,
): string[] {
  const { params, compiled } = generation;
  const { rootModules = {} } = folderGraph(generation, file) ?? compiled;
  const renderer = params.parts?.[partOfFile(params, file)]?.renderer;
  const folder = generation.stories.get(handle)?.folder;
  const preview =
    folder === undefined
      ? undefined
      : compiled.storybookPreviews?.[folder]?.selected?.module;
  return [
    rootModules[file] ?? file,
    ...(renderer ? [rootModules[renderer] ?? renderer] : []),
    ...(preview ? [preview] : []),
  ];
}

function moduleFiles(
  paths: ModulePaths,
  graph: Graph,
  roots: readonly string[],
): string[] {
  const key = JSON.stringify(roots);
  let files = graph.files.get(key);
  if (!files) {
    const names = new Set(roots);
    for (const name of names)
      for (const target of graph.imports.get(name) ?? []) names.add(target);
    files = [...names].map(
      (name) =>
        graph.installed.get(name) ?? path.resolve(paths.sourceRoot, name),
    );
    graph.files.set(key, files);
  }
  return files;
}

/** The graph that holds an entry, indexed once for all its entries. */
function graphOf(generation: Generation, file: string): Graph {
  let known = graphs.get(generation);
  if (!known) graphs.set(generation, (known = new Map()));
  const folder = generation.entryGraphs.get(file);
  let graph = known.get(folder);
  if (!graph) {
    const source = folderGraph(generation, file);
    const modules = source?.moduleGraph ?? generation.modules;
    graph = {
      imports: new Map(modules.map(({ path, imports }) => [path, imports])),
      installed: nodeModules(
        sidePaths(generation),
        source?.fetches ?? generation.compiled.vite!.modules,
      ),
      files: new Map(),
    };
    known.set(folder, graph);
  }
  return graph;
}

function folderGraph(generation: Generation, file: string) {
  const folder = generation.entryGraphs.get(file);
  return generation.compiled.vite?.folderGraphs?.find(
    (graph) => graph.folder === folder,
  );
}
