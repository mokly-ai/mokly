import path from "node:path";

import type { ViteModuleFetch } from "../generated/sidecar/ViteModuleFetch.js";

import type { ViteModuleNames } from "./vite-module-names.js";
import { viteFile, viteId, viteImporter } from "./vite-urls.js";

/**
 * A name for a module without a file. `roots` maps each folder that both sides
 * of a comparison name alike to that name, because an ID can hold a path. The
 * mark before that name keeps the ID apart from an ID with the name as text.
 * No file has a name with this start.
 */
export function virtualModuleName(
  id: string,
  roots: ReadonlyMap<string, string>,
): string {
  let name = viteId(id);
  for (const [root, logical] of [...roots].sort(
    ([a], [b]) => b.length - a.length,
  ))
    name = name.replaceAll(
      `${root.split(path.sep).join("/")}/`,
      `\0${logical}`,
    );
  return `/@id/${name}`;
}

/**
 * The IDs without a file whose code differs between graphs. Each setup has its
 * own plugins, so one such ID can name another module in another setup.
 */
export function splitVirtualModules(
  graphs: readonly (readonly ViteModuleFetch[])[],
): ReadonlySet<string> {
  const codes = new Map<string, string>();
  const split = new Set<string>();
  for (const { result } of graphs.flat()) {
    if (!("code" in result) || viteFile(result.id)) continue;
    // Vite adds its source map after the code.
    const [code] = result.code.split("\n//# sourceMappingSource=");
    const known = codes.get(result.id);
    if (known === undefined) codes.set(result.id, code!);
    else if (known !== code) split.add(result.id);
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
