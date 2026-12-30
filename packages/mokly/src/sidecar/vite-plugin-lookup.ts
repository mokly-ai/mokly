import type { ResolvedConfig } from "vite";

import { bareSpecifier } from "./specifier.js";
import { recordVitePackage } from "./vite-lookup-paths.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteFile } from "./vite-urls.js";

type VitePathResolver = ReturnType<ResolvedConfig["createResolver"]>;

/**
 * Give the package lookups of a plugin, such as Tailwind's `@plugin`, the
 * selected installation and the package roots after Vite's own lookup. A file
 * of the repository comes from the side that compiles. A lookup that also fails
 * there keeps Vite's result, because the plugin can look further itself.
 */
export function vitePackageResolver(
  lookup: ViteLookup,
  resolve: VitePathResolver,
): VitePathResolver {
  return async (source, importer, aliasOnly, ...rest) => {
    const resolved = await resolve(source, importer, aliasOnly, ...rest);
    if (aliasOnly || (resolved && viteFile(resolved))) return resolved;
    const target = await lookup.aliased(source, importer);
    if (resolved && !viteRenamed(source, target, resolved)) return resolved;
    const [from, ...others] = lookup.importers(target, importer).importers;
    recordVitePackage(lookup, target, from!, undefined, true);
    for (const other of others) {
      try {
        const id = await resolve(source, other, aliasOnly, ...rest);
        const file = id && viteFile(id);
        if (file)
          return (await lookup.paths.resolve(file)) + id.slice(file.length);
      } catch {
        // The next importer can still select a file.
      }
    }
    return resolved;
  };
}

/**
 * Whether an alias replaced `source` with the package name `target` and Vite
 * found no file for it, so that Vite gave the name itself back. Each other
 * result without a file, such as an excluded or a virtual module, is a choice.
 */
export function viteRenamed(
  source: string,
  target: string,
  resolved: string | undefined,
): boolean {
  return resolved === target && target !== source && bareSpecifier(target);
}
