/**
 * A module of `NODE_OPTIONS` can load a repository file later, such as in a timer or in a function
 * that a page calls. The keys of the renders do not hold this file. So each later render of the
 * process names it as a file that it loaded, and a base then takes this render only when it has the
 * same file.
 */
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { inside, logical, sourceFile } from "./path-scope.js";
import { isFile } from "./preload-addresses.js";
import { addressFile } from "./preload-packages.js";

/** The digest of the first bytes of each file, because Node loads a file once. */
const loads = new Map<string, string>();
const program = realpathSync.native(
  fileURLToPath(new URL("..", import.meta.url)),
);
let observing = false;

/**
 * Record each load of this process from now on, when the core asks for it, because such a module is a
 * file of the repository.
 */
export function observeLateLoads(): void {
  if (process.env["MOKLY_LATE_PRELOADS"] === undefined) return;
  observing = true;
  registerHooks({
    resolve(specifier, context, next) {
      const found = next(specifier, context);
      const file = observing ? addressFile(found.url) : undefined;
      if (file !== undefined && isFile(file)) record(realpathSync.native(file));
      return found;
    },
  });
}

/** The Vite adapter records the loads from its start, and it knows their callers. */
export function endLateLoads(): void {
  observing = false;
}

function record(file: string): void {
  if (loads.has(file) || inside(program, file)) return;
  if (file.split(path.sep).includes("node_modules")) return;
  loads.set(
    file,
    createHash("sha256").update(readFileSync(file)).digest("hex"),
  );
}

/** Add the files below `sourceRoot` to the result of a render. */
export function withLateLoads<T extends object>(
  sourceRoot: string,
  result: T,
): T & { repositoryLoads?: Record<string, string> } {
  if (!loads.size) return result;
  const root = realpathSync.native(sourceRoot);
  const own = [...loads].filter(([file]) => sourceFile(root, file));
  if (!own.length) return result;
  const files = own.map(([file, digest]) => [logical(root, file), digest]);
  return { ...result, repositoryLoads: Object.fromEntries(files) };
}
