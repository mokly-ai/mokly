/**
 * A module of `NODE_OPTIONS` can load a repository file later, such as in a function that a page
 * calls. The keys of the renders do not hold this file. So each later render of the process names it
 * as a file that it loaded, and a base then takes this render only when it has the same file.
 */
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { registerHooks } from "node:module";

import { logical, sourceFile } from "./path-scope.js";
import { isFile } from "./preload-addresses.js";
import { addressFile } from "./preload-packages.js";

const loads: Record<string, string> = {};
/** Whether the core asks for these files, because such a module is a file of the repository. */
let asked = process.env["MOKLY_LATE_PRELOADS"] !== undefined;

/** Record each load of this process from now on. */
export function observeLateLoads(sourceRoot: string): void {
  if (!asked) return;
  asked = false;
  const root = realpathSync.native(sourceRoot);
  registerHooks({
    resolve(specifier, context, next) {
      const found = next(specifier, context);
      const file = addressFile(found.url);
      if (file !== undefined && isFile(file))
        record(root, realpathSync.native(file));
      return found;
    },
  });
}

function record(root: string, file: string): void {
  if (!sourceFile(root, file)) return;
  // Node loads a file once, so the first bytes count.
  loads[logical(root, file)] ??= createHash("sha256")
    .update(readFileSync(file))
    .digest("hex");
}

/** Add the files to the result of a render. */
export function withLateLoads<T extends object>(
  result: T,
): T & { repositoryLoads?: Record<string, string> } {
  if (!Object.keys(loads).length) return result;
  return { ...result, repositoryLoads: { ...loads } };
}
