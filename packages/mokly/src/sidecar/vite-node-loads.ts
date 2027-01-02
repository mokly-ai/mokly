import { createHash } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import type { ResolveHookContext } from "node:module";
import path from "node:path";
import { types } from "node:util";

import type { Definitions } from "../generated/sidecar/Definitions.js";
import type { ViteModuleFetch } from "../generated/sidecar/ViteModuleFetch.js";

import type { Generation } from "./bundle.js";
import { ModulePaths } from "./module-paths.js";
import { mappedSide, nodeFile, required } from "./vite-node-files.js";
import { decisionsSince, workingLoads } from "./working-tree-evidence.js";

/**
 * The files that Node selected for each importer, for the life of the process, as Node
 * resolves an import once. Node shares a `require` between the files of a folder and
 * asks the hook for the first one alone, so the folder is the importer of a `require`.
 */
const imports = new Map<string, Set<string>>();
/** The names of modules without a file, which only a module hook of the project knows. */
const fileless = new Set<string>();
/**
 * The real path and the first bytes of each file outside `node_modules`, and of the manifest
 * that selects it, or nothing for a file of an installed package.
 */
const sources = new Map<string, { real: string; digest: string }[]>();
const modules = createRequire(import.meta.url);
/** When the process read the first bytes of each file in `sources`. */
const readTimes = new Map<string, number>();
/** The modules whose own `require` ran. An ES module has none, so each of them is CommonJS. */
const callers = new WeakSet<NodeJS.Module>();
/** The first bytes of each manifest that selects a source. Node can keep what it read then. */
const manifests = new Map<string, { digest: string; read: number }>();
/** The addresses and files whose bytes Node loaded. A lookup alone gives a file without a load. */
const loaded = new Set<string>();
/**
 * The files that Node selected for a repository file that it did not load itself: a source
 * that Vite evaluates, or the path that a `createRequire` names in place of its caller.
 */
const unloaded = new Map<string, Set<string>>();
const sides = new WeakMap<Generation, ModulePaths>();
let changes = 0;
let repositoryFile = false;

export function sidePaths(generation: Generation): ModulePaths {
  let paths = sides.get(generation);
  if (!paths) {
    paths = ModulePaths.createSync(generation.params);
    sides.set(generation, paths);
  }
  return paths;
}

/** The paths of a generation on a mapped side. A working tree needs no mapping. */
export function mappedPaths(generation: Generation): ModulePaths | undefined {
  const paths = sidePaths(generation);
  return mappedSide(paths) ? paths : undefined;
}

export function recordNodeImport(
  { parentURL, conditions }: ResolveHookContext,
  url: string,
): void {
  const parent = nodeFile(parentURL);
  const file = nodeFile(url);
  if (parent === undefined || file === undefined) return;
  if (fs.existsSync(file)) {
    fileless.delete(file);
    recordSource(file);
  } else fileless.add(file);
  if (!sources.has(parent) && !installed(parent)) {
    const files = unloaded.get(parent);
    if (!files?.has(file)) changes += 1;
    if (files) files.add(file);
    else unloaded.set(parent, new Set([file]));
  }
  const importer = required(conditions) ? path.dirname(parent) : parent;
  const files = imports.get(importer);
  if (files?.has(file)) return;
  changes += 1;
  if (files) files.add(file);
  else imports.set(importer, new Set([file]));
}

/**
 * Keep the bytes that Node loads now, because the file can differ from its first lookup. Node
 * can ask for a module again: it loads a module again after a failure, and not after a success.
 * A new query of a CommonJS or JSON module gives the values of the first load.
 * When the bytes differ then, no digest tells which of them a render used.
 */
export function recordNodeLoad(url: string): void {
  const file = nodeFile(url);
  const known = file === undefined ? undefined : sources.get(file);
  if (file === undefined || !known || sharedModule(file)) return;
  sources.delete(file);
  recordSource(file);
  const now = sources.get(file)!;
  const equal = now[0]?.digest === known[0]?.digest;
  if (loaded.has(url))
    sources.set(
      file,
      equal ? known : now.map(({ real }) => ({ real, digest: "" })),
    );
  if (!equal) changes += 1;
  loaded.add(url).add(file);
}

/** Keep a module that calls its `require`. */
export function keepCaller(module: NodeJS.Module): void {
  callers.add(module);
}

/**
 * Whether Node holds a module that all queries of the file share, as no ES module is. A CommonJS
 * module can export the namespace of an ES module that it required.
 */
export function sharedModule(file: string): boolean {
  const module = modules.cache[file];
  return (
    !!module?.loaded &&
    (callers.has(module) || !types.isModuleNamespaceObject(module.exports))
  );
}

/** Whether a path leads through the packages of an installation. */
export function installed(file: string): boolean {
  return file.split(path.sep).includes("node_modules");
}

function recordSource(file: string): void {
  if (sources.has(file)) return;
  sources.set(file, []);
  readTimes.set(file, Date.now());
  try {
    const real = fs.realpathSync.native(file);
    if (installed(real) || !fs.statSync(real).isFile()) return;
    repositoryFile = true;
    const files = [real, ...manifest(path.dirname(real))].map((real) => ({
      real,
      digest: digest(real),
    }));
    sources.set(file, files);
    for (const { real, digest } of files.slice(1))
      if (!manifests.has(real))
        manifests.set(real, { digest, read: Date.now() });
  } catch {
    // The load of an unreadable file reports its own error.
  }
}

/**
 * The real path and the first bytes of a repository file that Node selected, and then of the
 * manifest that selects it. Bytes that no digest proves give an empty one.
 */
export function firstReads(
  file: string,
): readonly { real: string; digest: string }[] {
  recordSource(file);
  return sources.get(file) ?? [];
}

/** When the process read the bytes that `firstReads` gives. */
export function firstReadTime(file: string): number {
  return readTimes.get(file) ?? Date.now();
}

/** The first bytes of a manifest that the process read for a source, and the time of that read. */
export function firstManifest(
  file: string,
): { digest: string; read: number } | undefined {
  const known = manifests.get(file);
  if (known || !fs.existsSync(file)) return known;
  const folder = fs.realpathSync.native(path.dirname(file));
  return manifests.get(path.join(folder, path.basename(file)));
}

/** The nearest manifest, which selects the file of a package. */
function manifest(directory: string): string[] {
  const file = path.join(directory, "package.json");
  const parent = path.dirname(directory);
  return fs.existsSync(file) || parent === directory
    ? [file].filter((file) => fs.existsSync(file))
    : manifest(parent);
}

function digest(file: string): string {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

/** A number that changes with each new load of this process, or zero without a repository file. */
export function loadsSince(): number {
  const decisions = decisionsSince();
  return repositoryFile || decisions ? changes + decisions : 0;
}

/**
 * The repository files that Node loaded for `starts`, with the digest of their first bytes.
 * `known` tells whether a file is a module of the graph. A load for another file that Node did
 * not load has no known caller, so it counts for each start.
 */
export function loadedFiles(
  paths: ModulePaths,
  starts: Iterable<string>,
  known: (file: string) => boolean,
): Record<string, string> {
  const loads: Record<string, string> = {};
  const unknown = callerless(paths, known);
  const others = [...unloaded]
    .filter(([parent]) => unknown(parent))
    .flatMap(([, files]) => [...files]);
  const files = reached([...starts, ...others]);
  for (const file of files)
    for (const { real, digest } of sources.get(file) ?? [])
      if (paths.repositoryOwned(real) && (loaded.has(file) || present(real)))
        loads[paths.name(real)] = digest;
  return { ...loads, ...workingLoads(paths, files) };
}

/** Whether a file is in the place of a caller that nothing tells, as a `createRequire` can name. */
export function callerless(
  paths: ModulePaths,
  known: (file: string) => boolean,
): (file: string) => boolean {
  return (file) =>
    paths.repositoryOwned(file) && !sources.has(file) && !known(file);
}

/** Whether a file is there now. A module can remove a file that it only resolved. */
function present(file: string): boolean {
  return fs.statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;
}

/** The file of each installed module of a graph, by its graph name. */
export function nodeModules(
  paths: ModulePaths,
  fetches: readonly ViteModuleFetch[],
): Map<string, string> {
  return new Map(
    fetches.flatMap(({ result }) => {
      const file = "externalize" in result && nodeFile(result.externalize);
      return file ? [[paths.name(file), file] as const] : [];
    }),
  );
}

/**
 * The render keys of a mapped side need these files. The graph of the working
 * tree has the installed module alone, and its document would else stand in.
 */
export function repositoryLoads(
  generation: Generation,
): Definitions["repositoryLoads"] {
  const { vite } = generation.compiled;
  const paths = vite && mappedPaths(generation);
  if (!paths) return;
  const { modules, folderGraphs = [] } = vite;
  const loads: NonNullable<Definitions["repositoryLoads"]> = {};
  const digests = new Map<string, string>();
  const known = (file: string) => {
    let value = digests.get(file);
    if (value === undefined) digests.set(file, (value = digest(file)));
    return value;
  };
  const entries = nodeModules(paths, [
    ...modules,
    ...folderGraphs.flatMap(({ fetches }) => fetches),
  ]);
  for (const [name, entry] of entries) {
    const loaded = reached([entry]);
    const files = [...loaded]
      .filter(
        (file) =>
          paths.repositoryOwned(file) && !fileless.has(file) && present(file),
      )
      .sort();
    const working = workingLoads(paths, loaded);
    if (files.length || Object.keys(working).length)
      loads[name] = {
        ...Object.fromEntries(
          files.map((file) => [paths.name(file), known(file)]),
        ),
        ...working,
      };
  }
  return Object.keys(loads).length ? loads : undefined;
}

/** The files that Node loaded for `starts`, and `starts` themselves. */
export function reached(starts: Iterable<string>): Set<string> {
  const files = new Set(starts);
  for (const file of files)
    for (const importer of [file, path.dirname(file)])
      for (const target of imports.get(importer) ?? []) files.add(target);
  return files;
}
