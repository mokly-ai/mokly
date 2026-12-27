import fs from "node:fs";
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

const nativeExtensions = [".js", ".json", ".node"];

/**
 * The files whose change can repair a failed PostCSS request. `reported` gives the files that the
 * plugins named before the failure. A file that changed after the last read of a plugin has no
 * state, also when a plugin named it, so Serve sees a correction that a person saves during the
 * request. As in the inventory of a good request, the files of the installed packages are no
 * inputs.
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
  const states = new Map<string, string | null>();
  for (const file of modules)
    if (repositoryModule(sourceRoot, file)) states.set(file, pathState(file));
  const digests = new Map<string, string>();
  for (const { kind, path: file, digest } of reads) {
    const state = pathState(file);
    if (state === null || !repositoryModule(sourceRoot, file)) continue;
    states.set(file, state);
    if (kind === "whole-file") digests.set(file, digest);
  }
  for (const [file, state] of await digestStates(digests))
    states.set(file, state);
  for (const file of reported) {
    const real = realPath(file);
    if (repositoryModule(sourceRoot, real))
      states.set(file, digests.has(real) ? states.get(real)! : pathState(file));
  }
  for (const [file, state] of missingReads(error))
    if (!states.has(file)) states.set(file, state);
  return failedLookups(paths, states, absentCandidates());
}

/** The files that a plugin tried to read or to load, from the errors of a failure. */
function* missingReads(error: unknown): Generator<[string, string | null]> {
  const seen = new Set<unknown>();
  while (error instanceof Error && !seen.has(error)) {
    seen.add(error);
    if (missingFile(error) && "path" in error && typeof error.path === "string")
      yield [path.resolve(error.path), null];
    for (const file of missingModule(error)) yield [file, pathState(file)];
    error = error.cause;
  }
}

/** The files that Node tried for a computed `require` of a path, from its own error. */
function* missingModule(error: Error): Generator<string> {
  const { code, path: manifest } = error as NodeJS.ErrnoException;
  const { requireStack } = error as { requireStack?: string[] };
  if (code !== "MODULE_NOT_FOUND") return;
  if (manifest) yield manifest;
  const name = /^Cannot find module '(.+)'/.exec(error.message)?.[1];
  const importer = requireStack?.[0];
  if (
    !name ||
    !(path.isAbsolute(name) || (importer && /^\.\.?[\\/]/.test(name)))
  )
    return;
  const file = path.resolve(path.dirname(importer ?? name), name);
  yield file;
  yield path.join(file, "package.json");
  for (const extension of nativeExtensions) {
    yield file + extension;
    yield path.join(file, "index" + extension);
  }
}

function realPath(file: string): string {
  try {
    return fs.realpathSync.native(file);
  } catch {
    return file;
  }
}
