import type { ResolvedConfig } from "vite";

import { missingImports } from "./missing-imports.js";
import { bareSpecifier } from "./specifier.js";
import { lookupPath } from "./vite-lookup-paths.js";
import type { ViteLookup } from "./vite-resolution.js";

type ResolverOptions = NonNullable<
  Parameters<ResolvedConfig["createResolver"]>[0]
>;

/** The options of the Vite resolver that found no file. */
export type VitePathOptions = Pick<
  ResolverOptions,
  "extensions" | "mainFields" | "tryIndex" | "tryPrefix"
>;

/**
 * Record each file that can give `target` a file, after a lookup from `from` found none. Only a
 * failed request reports them. A package name, a virtual module, and a URL name no path. Only a
 * stylesheet import reads a `bare` name as a path.
 */
export function recordMissingVitePath(
  lookup: ViteLookup,
  target: string,
  from: string,
  { extensions = [], mainFields = [], tryPrefix }: VitePathOptions,
  bare = false,
): void {
  if (!bare && bareSpecifier(target)) return;
  const local = lookupPath(lookup, target, from);
  if (local === undefined) return;
  missingImports(lookup.paths).recordPath(local, {
    mainFields,
    resolveExtensions: extensions,
    ...(tryPrefix && { prefix: tryPrefix }),
  });
}

/**
 * Record a selected `file` that no side can read, and keep the error. Vite selects the target of
 * an export or of a `tsconfig.json` path without a check that the file exists.
 */
export function missingTarget(
  lookup: ViteLookup,
  file: string,
  from: string,
  options: VitePathOptions,
): (error: unknown) => never {
  return (error) => {
    recordMissingVitePath(lookup, file, from, options);
    throw error;
  };
}
