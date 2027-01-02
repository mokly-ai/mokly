import { existsSync } from "node:fs";
import type { ResolveFnOutput, ResolveHookContext } from "node:module";

import { servedBase } from "./base-resolve-hooks.js";
import { nodeFile, sideModule } from "./vite-node-files.js";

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
 * The module of this side for an answer that no hook of Mokly saw. Its address selects the file, and
 * not the name of the request, which can look like the name of a package.
 */
export function lateAnswer(
  context: ResolveHookContext,
  answer: ResolveFnOutput,
): ResolveFnOutput {
  const paths = servedBase();
  return paths ? sideModule(paths, answer.url, context, answer) : answer;
}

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
