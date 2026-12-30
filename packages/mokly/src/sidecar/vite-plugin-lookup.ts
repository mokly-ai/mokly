import type { ResolvedConfig } from "vite";

import { recordVitePackage } from "./vite-lookup-paths.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteFile } from "./vite-urls.js";

type VitePathResolver = ReturnType<ResolvedConfig["createResolver"]>;

/**
 * Give the package lookups of a plugin, such as Tailwind's `@plugin`, the
 * selected installation and the package roots after Vite's own lookup. A file
 * of the repository comes from the side that compiles.
 */
export function vitePackageResolver(
  lookup: ViteLookup,
  resolve: VitePathResolver,
): VitePathResolver {
  return async (source, importer, aliasOnly, ...rest) => {
    const resolved = await resolve(source, importer, aliasOnly, ...rest);
    // An alias that names a package comes back as that name when Vite misses it.
    if (aliasOnly || (resolved && viteFile(resolved))) return resolved;
    const target = await lookup.aliased(source, importer);
    const [from, ...others] = lookup.importers(target, importer).importers;
    recordVitePackage(lookup, target, from!, undefined, true);
    for (const other of others) {
      const id = await resolve(source, other, aliasOnly, ...rest);
      const file = id && viteFile(id);
      if (file)
        return (await lookup.paths.resolve(file)) + id.slice(file.length);
    }
    return resolved;
  };
}
