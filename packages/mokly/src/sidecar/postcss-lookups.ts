import fs from "node:fs";
import path from "node:path";

import type { PostcssRead } from "../generated/sidecar/PostcssRead.js";

import { digestStates, failedLookups } from "./failed-lookups.js";
import type { FailedLookups } from "./failed-lookups.js";
import { missingFile, rangeDigest } from "./file-digests.js";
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
 * state, also when a plugin named it, and one that is gone has the state of no file. So Serve sees
 * a correction that a person makes during the request. As in the inventory of a good request, the
 * files of the installed packages are no inputs.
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
  const observed = new Set<string>();
  const gone = new Set<string>();
  for (const { kind, path: file, digest } of reads) {
    if (!repositoryModule(sourceRoot, file)) continue;
    const state = pathState(file);
    observed.add(file);
    if (state === null) gone.add(file);
    else {
      states.set(file, state);
      if (kind === "whole-file") digests.set(file, digest);
    }
  }
  for (const [file, state] of await digestStates(digests, gone))
    states.set(file, state);
  for (const file of changedRanges(reads))
    if (states.has(file) && !digests.has(file)) states.set(file, null);
  for (const file of reported) {
    const real = realPath(file);
    if (!repositoryModule(sourceRoot, real)) continue;
    const read = [file, real].find((name) => observed.has(name));
    if (read !== undefined && gone.has(read)) gone.add(file);
    states.set(
      file,
      read === undefined ? pathState(file) : (states.get(read) ?? null),
    );
  }
  for (const [file, state] of missingReads(error))
    if (!states.has(file)) states.set(file, state);
  return failedLookups(paths, states, absentCandidates(), gone);
}

/** The files that have other bytes now in a range that a plugin read last. */
function* changedRanges(reads: Iterable<PostcssRead>): Generator<string> {
  const ranges = new Map<
    string,
    Extract<PostcssRead, { kind: "byte-range" }>
  >();
  for (const read of reads)
    if (read.kind === "byte-range")
      ranges.set(
        JSON.stringify([read.path, read.offset, read.requested]),
        read,
      );
  for (const { path: file, digest, offset, requested } of ranges.values())
    try {
      if (rangeDigest(file, offset, requested) !== digest) yield file;
    } catch {
      // A file that cannot be read again keeps its current state.
    }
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
