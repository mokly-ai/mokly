import { createHash } from "node:crypto";
import fs from "node:fs";
import type { ResolveHookContext } from "node:module";
import path from "node:path";

import type { Generation } from "./bundle.js";
import { ModulePaths } from "./module-paths.js";
import { mappedSide, nodeFile } from "./vite-node-files.js";

/** The repository files that Node loaded behind each installed module, with their digests. */
export type RepositoryLoads = Record<string, Record<string, string>>;

/**
 * The files that Node selected for each importer, for the life of the process, as Node
 * resolves an import once. Node shares a `require` between the files of a folder and
 * asks the hook for the first one alone, so the folder is the importer of a `require`.
 */
const imports = new Map<string, Set<string>>();
const sides = new WeakMap<Generation, ModulePaths | null>();

/** The paths of a generation on a mapped side. A working tree needs no mapping. */
export function mappedPaths(generation: Generation): ModulePaths | undefined {
  let paths = sides.get(generation);
  if (paths === undefined) {
    paths = ModulePaths.createSync(generation.params);
    if (!mappedSide(paths)) paths = null;
    sides.set(generation, paths);
  }
  return paths ?? undefined;
}

export function recordNodeImport(
  { parentURL, conditions }: ResolveHookContext,
  url: string,
): void {
  const parent = nodeFile(parentURL);
  const file = nodeFile(url);
  if (parent === undefined || file === undefined) return;
  const required = Array.from(conditions).includes("require");
  const importer = required ? path.dirname(parent) : parent;
  const files = imports.get(importer);
  if (files) files.add(file);
  else imports.set(importer, new Set([file]));
}

/**
 * The render keys of a mapped side need these files. The graph of the working
 * tree has the installed module alone, and its document would else stand in.
 */
export function repositoryLoads(
  generation: Generation,
): RepositoryLoads | undefined {
  const { vite } = generation.compiled;
  const paths = vite && mappedPaths(generation);
  if (!paths) return;
  const { modules, folderGraphs = [] } = vite;
  const loads: RepositoryLoads = {};
  const digests = new Map<string, string>();
  const digest = (file: string) => {
    let value = digests.get(file);
    if (value === undefined) {
      value = createHash("sha256").update(fs.readFileSync(file)).digest("hex");
      digests.set(file, value);
    }
    return value;
  };
  for (const { result } of [
    ...modules,
    ...folderGraphs.flatMap(({ fetches }) => fetches),
  ]) {
    const entry = "externalize" in result && nodeFile(result.externalize);
    if (!entry || loads[paths.name(entry)]) continue;
    const files = [...reached(entry)]
      .filter((file) => paths.repositoryOwned(file))
      .sort();
    if (files.length)
      loads[paths.name(entry)] = Object.fromEntries(
        files.map((file) => [paths.name(file), digest(file)]),
      );
  }
  return Object.keys(loads).length ? loads : undefined;
}

function reached(entry: string): Set<string> {
  const files = new Set([entry]);
  for (const file of files)
    for (const importer of [file, path.dirname(file)])
      for (const target of imports.get(importer) ?? []) files.add(target);
  return files;
}
