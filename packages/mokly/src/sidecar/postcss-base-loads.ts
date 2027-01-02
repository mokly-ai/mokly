import fs from "node:fs";
import type { ResolveFnOutput, ResolveHookContext } from "node:module";
import { fileURLToPath } from "node:url";

import { answerResolve, registerSideHooks } from "./base-resolve-hooks.js";
import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import { ownLookups } from "./postcss-own-lookups.js";
import { markSyncReader, nativeSyncReaders } from "./postcss-read-position.js";
import { resolvePaths } from "./resolve-paths.js";
import {
  nativeRequire,
  nodeFile,
  required,
  selectNodeFile,
  sideModule,
} from "./vite-node-files.js";
import { observeWrittenFiles } from "./vite-written-files.js";

const runtime = fileURLToPath(new URL("../..", import.meta.url));

/**
 * Give a base its own repository files when Node loads them for a PostCSS module. The process
 * serves one side for its whole life.
 */
export function mapBaseLoads(paths: ModulePaths): void {
  const native = nativeSyncReaders();
  observeWrittenFiles();
  if (native) markSyncReader(fs.openSync);
  registerSideHooks(() => (ownLookups.active ? undefined : { base: paths }), {
    resolve(specifier, context, nextResolve) {
      const parent = nodeFile(context.parentURL);
      if (ownLookups.active || parent === undefined || inside(runtime, parent))
        return nextResolve(specifier, context);
      const found =
        resolvePaths(specifier, context, nextResolve, (found) => found) ??
        selectNodeFile(paths, specifier, context, {
          next: nextResolve,
          native: (run) => ownLookups.run(run),
        });
      return baseFile(paths, specifier, context, found);
    },
    load: (url, context, nextLoad) =>
      nativeRequire(url, context, nextLoad(url, context)),
  });
  answerResolve();
}

/** A package can expect the code of Node for a file that the base lacks. */
function baseFile(
  paths: ModulePaths,
  specifier: string,
  context: ResolveHookContext,
  found: ResolveFnOutput,
): ResolveFnOutput {
  try {
    return sideModule(paths, specifier, context, found);
  } catch (error) {
    const code = required(context.conditions)
      ? "MODULE_NOT_FOUND"
      : "ERR_MODULE_NOT_FOUND";
    throw Object.assign(error as Error, { code });
  }
}
