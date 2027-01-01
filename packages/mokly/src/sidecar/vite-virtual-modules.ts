import path from "node:path";

import type { ViteModuleFetch } from "../generated/sidecar/ViteModuleFetch.js";

import type { ViteCompiledExports } from "./vite-compiled-exports.js";
import type { ViteModuleNames } from "./vite-module-names.js";
import { viteFile, viteId, viteImporter } from "./vite-urls.js";

/**
 * A name for a module without a file. The ID can hold a path, and both sides of
 * a comparison keep `roots` in the same order. So the place in that list stands
 * for each root, after a mark that no path has. No file has such a name.
 */
export function virtualModuleName(
  id: string,
  roots: readonly string[],
): string {
  const folders = roots.map((root, index): [string, string] => [
    `${root.split(path.sep).join("/")}/`,
    `\0${index}/`,
  ]);
  let name = viteId(id);
  for (const [folder, mark] of folders.sort(([a], [b]) => b.length - a.length))
    name = name.replaceAll(folder, mark);
  return `/@id/${name}`;
}

/**
 * The IDs without a file whose code differs between setups. Each setup has its
 * own plugins, so one such ID can name another module in another setup.
 */
export function splitVirtualModules(
  graphs: readonly (readonly ViteModuleFetch[])[],
  setups: readonly (Pick<ViteCompiledExports, "get"> | undefined)[],
): ReadonlySet<string> {
  const codes = new Map<string, string | undefined>();
  const split = new Set<string>();
  for (const [index, modules] of graphs.entries())
    for (const { result } of modules) {
      if (!("code" in result) || viteFile(result.id)) continue;
      const code = setups[index]?.get(result.id)?.virtualCode;
      if (!codes.has(result.id)) codes.set(result.id, code);
      else if (codes.get(result.id) !== code) split.add(result.id);
    }
  return split;
}

/**
 * Give the names of the files that import a module without a file, directly or
 * through other such modules. The module graph has no node for such a module.
 */
export function virtualModuleImporters(
  modules: readonly ViteModuleFetch[],
  names: Pick<ViteModuleNames, "module">,
): (id: string) => readonly string[] {
  const parents = new Map<string, string>();
  const importers = new Map<string, Set<string>>();
  for (const { result, importer } of modules) {
    if (!("code" in result) || viteFile(result.id) || !importer) continue;
    const parent = viteImporter(result);
    parents.set(result.id, parent);
    const known = importers.get(parent);
    if (known) known.add(importer);
    else importers.set(parent, new Set([importer]));
  }
  return (id) => {
    const reached = new Set([parents.get(id) ?? id]);
    // A set visits each value that the loop adds.
    for (const parent of reached)
      for (const importer of importers.get(parent) ?? []) reached.add(importer);
    return [...reached].filter(viteFile).map(names.module);
  };
}
