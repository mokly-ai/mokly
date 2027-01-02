import type { ModulePaths } from "./module-paths.js";
import { packageCopies, recordPassedCopies } from "./package-copies.js";
import type { PackageCopy } from "./package-copies.js";
import { bareSpecifier } from "./specifier.js";
import { listVitePath, recordVitePath } from "./vite-lookup-paths.js";
import type { VitePathOptions } from "./vite-missing-paths.js";
import type { ViteLookup } from "./vite-resolution.js";
import { recordVitePackage, recordViteSupplier } from "./vite-search-plan.js";
import type { ViteSearchPlan } from "./vite-search-plan.js";

/**
 * The copies of the package `target` in the order of the search, before the lookup. Only the
 * stylesheet lookup of Vite takes a package that is one file, such as `ui.css`.
 */
export function vitePackageCopies(
  paths: ModulePaths,
  { folders }: ViteSearchPlan,
  target: string,
  { extensions = [], mainFields = [], tryPrefix }: VitePathOptions,
  oneFile = false,
): readonly PackageCopy[] {
  return packageCopies(paths, folders, target, {
    mainFields,
    resolveExtensions: extensions,
    oneFile,
    ...(tryPrefix && { prefix: tryPrefix }),
  });
}

/** The state before a lookup of a module import that decides its inputs. */
interface ImportState {
  readonly local: string | undefined;
  readonly copies: readonly PackageCopy[];
  readonly options: VitePathOptions;
}

export async function viteImportState(
  lookup: ViteLookup,
  plan: ViteSearchPlan,
  target: string,
  options: VitePathOptions,
): Promise<ImportState> {
  return {
    options,
    local: await listVitePath(lookup, target, plan.from),
    copies: vitePackageCopies(lookup.paths, plan, target, options),
  };
}

/** Record where a new file can win the next lookup of a module import. */
export async function recordViteImport(
  lookup: ViteLookup,
  plan: ViteSearchPlan,
  target: string,
  selected: string,
  { local, copies, options }: ImportState,
): Promise<void> {
  if (!bareSpecifier(target)) {
    await recordVitePath(lookup, local, selected);
    return;
  }
  recordVitePackage(lookup.paths, plan, target, selected);
  recordPassedCopies(lookup.paths, copies, selected);
  recordViteSupplier(lookup.paths, plan, target, selected, options);
}
