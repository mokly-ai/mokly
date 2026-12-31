import { realpathSync } from "node:fs";

import type { ResolvedConfig } from "vite";

import { bareSpecifier } from "./specifier.js";
import type { ViteLookup } from "./vite-resolution.js";
import {
  recordPackageRoots,
  recordVitePackage,
  viteRootCanWin,
} from "./vite-search-plan.js";
import { viteFile } from "./vite-urls.js";

type VitePathResolver = ReturnType<ResolvedConfig["createResolver"]>;

/**
 * Give the package lookups of a plugin, such as Tailwind's `@plugin`, the
 * selected installation and the package roots after Vite's own lookup. A file
 * of the repository comes from the side that compiles, unless the plan gives its
 * place to a copy of the Vite root. A lookup that also fails there keeps Vite's
 * result, because the plugin can look further itself.
 */
export function vitePackageResolver(
  lookup: ViteLookup,
  resolve: VitePathResolver,
): VitePathResolver {
  return async (source, importer, aliasOnly, ...rest) => {
    const resolved = await resolve(source, importer, aliasOnly, ...rest);
    if (aliasOnly) return resolved;
    const own = resolved && viteFile(resolved);
    // An alias can run code of the project, so it runs only when a retry can help.
    if (own && !viteRootCanWin(lookup, importer)) return resolved;
    const target = await lookup.aliased(source, importer);
    if (resolved && !own && !viteRenamed(source, target, resolved))
      return resolved;
    const plan = lookup.plan(target, importer, {
      probe: false,
      ...(!importer && { rooted: true }),
    });
    const reached = customAlias(lookup, source) ? "" : target;
    if (own && !plan.yields(own, reached)) return resolved;
    recordPackageRoots(lookup.paths, target);
    recordVitePackage(lookup.paths, plan, target, undefined, true);
    for (const { importer: other, root, keeps } of plan.candidates.slice(1)) {
      try {
        const id = await resolve(source, other, aliasOnly, ...rest);
        const file = id && viteFile(id);
        if (file && (!root || keeps(() => realpathSync(file))))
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

/**
 * Whether an alias with code of its own chooses the file of `source`. The lookup
 * of Vite then does not search for the package.
 */
export function customAlias({ aliases }: ViteLookup, source: string): boolean {
  const alias = aliases.find(({ find }) => aliasMatches(find, source));
  return alias?.customResolver != null;
}

/** Whether Vite applies the alias `find` to `source`. */
export function aliasMatches(find: string | RegExp, source: string): boolean {
  return typeof find === "string"
    ? source === find || source.startsWith(find + "/")
    : new RegExp(find).test(source);
}
