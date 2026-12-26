import path from "node:path";

import { digestStates, failedLookups } from "./failed-lookups.js";
import type { FailedLookups } from "./failed-lookups.js";
import { missingFile } from "./file-digests.js";
import { pathState } from "./file-states.js";
import type { ModulePaths } from "./module-paths.js";
import { loadedModulePaths, readEvidence } from "./postcss-evidence.js";
import { absentCandidates } from "./postcss-relative-source.js";
import {
  loadedFiles,
  nodeLoadedFiles,
  repositoryModule,
} from "./postcss-resolution.js";

/**
 * The files whose change can repair a failed PostCSS request. `reported` gives the files that the
 * plugins named before the failure. As in the inventory of a good request, the files of the
 * installed packages are no inputs.
 */
export async function postcssLookups(
  paths: ModulePaths,
  error: unknown,
  reported: Iterable<string>,
): Promise<FailedLookups> {
  const { sourceRoot } = paths;
  const { modules, reads } = readEvidence([
    ...paths.resolvedDependencies,
    ...loadedFiles(sourceRoot),
    ...nodeLoadedFiles(sourceRoot, loadedModulePaths()).keys(),
  ]);
  const digests = new Map<string, string | undefined>();
  for (const file of [...modules, ...reads.map(({ path }) => path)])
    if (repositoryModule(sourceRoot, file)) digests.set(file, undefined);
  for (const { kind, path, digest } of reads)
    if (kind === "whole-file" && digests.has(path)) digests.set(path, digest);
  const states = await digestStates(digests);
  for (const file of reported)
    if (!states.has(file)) states.set(file, pathState(file));
  return failedLookups(paths, states, [
    ...absentCandidates(),
    ...missingReads(error),
  ]);
}

/** The files that a plugin tried to read or to load, from the errors of a failure. */
function* missingReads(error: unknown): Generator<string> {
  const seen = new Set<unknown>();
  while (error instanceof Error && !seen.has(error)) {
    seen.add(error);
    if (missingFile(error) && "path" in error && typeof error.path === "string")
      yield path.resolve(error.path);
    yield* missingModule(error);
    error = error.cause;
  }
}

/** The files that Node tried for a computed `require` of a path, from its own error. */
function* missingModule(error: Error): Generator<string> {
  const { code, requireStack } = error as NodeJS.ErrnoException & {
    requireStack?: string[];
  };
  if (code !== "MODULE_NOT_FOUND" || !requireStack?.[0]) return;
  const name = /^Cannot find module '(.+)'/.exec(error.message)?.[1];
  if (!name || !(path.isAbsolute(name) || /^\.\.?[\\/]/.test(name))) return;
  const file = path.resolve(path.dirname(requireStack[0]), name);
  for (const extension of ["", ".js", ".json", ".node"]) yield file + extension;
}
