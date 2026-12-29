import path from "node:path";

import { ImportLinks } from "./import-links.js";
import { sourceFile } from "./path-scope.js";
import { bareSpecifier } from "./specifier.js";
import type { ViteInputs } from "./vite-plugin.js";
import type { CompiledViteGraph } from "./vite-recipe.js";
import { viteFile } from "./vite-urls.js";

/** The paths by which the imports of the Vite graphs reach their modules through a link. */
export async function viteImportLinks(
  graphs: readonly CompiledViteGraph[],
): Promise<string[]> {
  const files = new Set<string>();
  for (const { open, compile } of graphs) {
    const modules = new Set(compile.modules.map((module) => module.path));
    const { resolve, plugins } = open.setup.server.config;
    const tsconfig =
      ("tsconfigPaths" in resolve && resolve.tsconfigPaths === true) ||
      plugins.some(({ name }) => name === "vite-tsconfig-paths");
    const lookup = {
      mainFields: resolve.mainFields,
      resolveExtensions: resolve.extensions,
    };
    const links = new ImportLinks(open.input.paths, lookup, tsconfig);
    await addGraph(open.input, modules, links);
    for (const file of links.files) files.add(file);
  }
  return [...files].sort();
}

async function addGraph(
  { paths, lookup, resolutions }: ViteInputs,
  modules: ReadonlySet<string>,
  links: ImportLinks,
): Promise<void> {
  for (const [id, imports] of resolutions) {
    const importer = viteFile(id);
    if (
      !importer ||
      !paths.repositoryOwned(importer) ||
      !modules.has(paths.name(importer))
    )
      continue;
    for (const [source, target] of imports) {
      const selected = viteFile(target);
      if (!selected) continue;
      if (bareSpecifier(source) && !sourceFile(paths.sourceRoot, selected))
        continue;
      const name = await lookup.aliased(
        await lookup.withOwnerAlias(source, importer),
        importer,
      );
      const directory = path.dirname(importer);
      links.add(name, directory, selected);
      // A URL that starts with a slash names a file below the Vite root.
      if (path.isAbsolute(name))
        links.add(path.join(lookup.root, name), directory, selected);
    }
  }
}
