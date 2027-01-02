import fs from "node:fs";
import nodeModule from "node:module";
import { fileURLToPath } from "node:url";

import { baseModule, resolveBaseFile } from "./base-modules.js";
import { answerResolve, registerSideHooks } from "./base-resolve-hooks.js";
import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import { hasAsynchronousLoader } from "./postcss-evidence.js";
import { mixedLoadHooksSupported } from "./postcss-loader-options.js";
import { ownLookups } from "./postcss-own-lookups.js";
import { markSyncReader, nativeSyncReaders } from "./postcss-read-position.js";
import { resolvePaths } from "./resolve-paths.js";
import { nativeRequire, nodeFile } from "./vite-node-files.js";
import { observeWrittenFiles } from "./vite-written-files.js";

const runtime = fileURLToPath(new URL("../..", import.meta.url));

/**
 * Give a base its own repository files when Node loads them for a PostCSS module. The process
 * serves one side for its whole life.
 */
export function mapBaseLoads(paths: ModulePaths): void {
  const native = nativeSyncReaders();
  observeWrittenFiles({ states: false });
  if (native) markSyncReader(fs.openSync);
  registerSideHooks(() => (ownLookups.active ? undefined : { base: paths }), {
    decides: true,
    resolve(specifier, context, nextResolve) {
      const parent = nodeFile(context.parentURL);
      if (ownLookups.active || parent === undefined || inside(runtime, parent))
        return nextResolve(specifier, context);
      const request = {
        paths,
        specifier,
        context,
        next: nextResolve,
        native: ownLookups.run,
      };
      return (
        resolvePaths(specifier, context, nextResolve, (found) =>
          baseModule(request, found),
        ) ?? resolveBaseFile(request)
      );
    },
  });
  answerResolve();
  keepRequire();
}

/**
 * Give an imported CommonJS module the `require` that runs the hooks. A later release does so
 * itself, and an earlier one cannot run a load hook beside an asynchronous loader of the project.
 */
function keepRequire(): void {
  if (mixedLoadHooksSupported || hasAsynchronousLoader()) return;
  const hooks = nodeModule.registerHooks({
    load: (url, context, nextLoad) =>
      nativeRequire(url, context, nextLoad(url, context)),
  });
  const { register } = nodeModule;
  nodeModule.register = (...args: unknown[]) => {
    hooks.deregister();
    return Reflect.apply(register, nodeModule, args);
  };
  nodeModule.syncBuiltinESMExports();
}
