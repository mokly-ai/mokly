import { existsSync } from "node:fs";
import type { LoadHookSync, ResolveHookContext } from "node:module";

import { servesBase } from "./base-resolve-hooks.js";
import { nativeRequire, nodeFile } from "./vite-node-files.js";

/** Record the module `url` that a hook of the project gives for a request. */
type RecordAnswer = (
  specifier: string,
  context: ResolveHookContext,
  url: string,
) => void;

let record: RecordAnswer | undefined;

/** Let `next` record each answer for which the hook of Mokly did not run. */
export function recordAnswers(next: RecordAnswer): void {
  record = next;
}

export const recordAnswer: RecordAnswer = (...answer) => record?.(...answer);

/**
 * Keep the packages of a module on a base when a hook of the project gives its source. The load
 * hooks of Mokly do this too, but a hook that the project registers later runs after them.
 */
export const lateLoad: LoadHookSync = (url, context, nextLoad) => {
  const loaded = nextLoad(url, context);
  return servesBase() ? nativeRequire(url, context, loaded) : loaded;
};

/** The file of a module. A hook of the project can also give an address that names no path. */
export function selectedFile(url: string | undefined): string | undefined {
  try {
    return nodeFile(url);
  } catch {
    return undefined;
  }
}

/** The file of a module URL. A hook of the project can also name a module that has no file. */
export function existingFile(url: string): string | undefined {
  const file = nodeFile(url);
  return file !== undefined && existsSync(file) ? file : undefined;
}
