import fs from "node:fs";
import path from "node:path";

import { cooperativeYield } from "./cooperative-yield.js";
import { SidecarError } from "./errors.js";
import {
  metadataDigest,
  missingFile,
  skippedMetadata,
} from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import { FRAME_LIMIT } from "./transport.js";

/** esbuild also selects a FIFO, a socket, or a device as a file. */
const loadable = (entry: fs.Dirent) => !entry.isDirectory();

/** Capture file membership without retaining source contents. */
export async function directoryFiles(
  directory: string,
  limit = FRAME_LIMIT / 2,
  listed = loadable,
): Promise<string[]> {
  const pause = cooperativeYield();
  if (pause) await pause;
  try {
    const names: string[] = [];
    let bytes = 2;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const pause = cooperativeYield();
      if (pause) await pause;
      if (!listed(entry)) continue;
      bytes += Buffer.byteLength(JSON.stringify(entry.name)) + 1;
      if (bytes > limit) throw directoryLimit();
      names.push(entry.name);
    }
    return names.sort();
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      ["ENOENT", "ENOTDIR"].includes(String(error.code))
    )
      return [];
    throw error;
  }
}

export function directoryLimit(): SidecarError {
  return new SidecarError(
    "bundle-failed",
    `Compiled bundle data needs more than ${FRAME_LIMIT} bytes. The sidecar limit is ${FRAME_LIMIT} bytes. Reduce the bundle and retry.`,
  );
}

/** Resolution reads ancestor manifests and tsconfig files, including absent candidates. */
export async function resolutionInputs(
  paths: ModulePaths,
  consumed: Iterable<string>,
  inputs: Record<string, string | null>,
  metadataInputs: Record<string, string | null>,
  recorded?: Map<string, string>,
) {
  const { directories } = await resolutionDirectories(
    paths,
    consumed,
    inputs,
    metadataInputs,
    recorded,
  );
  const inputDirectories = await directorySnapshots(directories);
  return {
    inputDirectories: Object.fromEntries(inputDirectories),
    metadataDirectories: Object.fromEntries(
      [...inputDirectories].map(([file, names]) => [
        paths.metadataName(file),
        names,
      ]),
    ),
  };
}

/**
 * Record the files of `resolutionInputs`, and return its directories without a
 * read: all of them, and those of the recorded lookups.
 */
export async function resolutionDirectories(
  paths: ModulePaths,
  consumed: Iterable<string>,
  inputs: Record<string, string | null>,
  metadataInputs: Record<string, string | null>,
  recorded = new Map<string, string>(),
) {
  const ancestors = new Set<string>();
  for (const directory of paths.lookups.directories) {
    recorded.set(directory, await metadataPath(paths, directory));
    const pause = cooperativeYield();
    if (pause) await pause;
  }
  const lookups = new Set(recorded.values());
  const directories = new Set(lookups);
  for (const file of consumed) {
    let directory = path.dirname(file);
    directories.add(directory);
    const root = inside(paths.sourceRoot, file)
      ? paths.sourceRoot
      : paths.dependencyDirectory(file)!;
    while (inside(root, directory)) {
      ancestors.add(directory);
      if (directory === root) break;
      directory = path.dirname(directory);
    }
    const pause = cooperativeYield();
    if (pause) await pause;
  }
  for (const lookup of [...paths.lookups.files].sort()) {
    const file = await metadataPath(paths, lookup);
    metadataInputs[paths.metadataName(file)] = inputs[file] =
      await skippedDigest(paths, file, inputs);
  }
  for (const lookup of [...paths.lookups.absences].sort()) {
    const file = await metadataPath(paths, lookup);
    if (inputs[file] === undefined)
      metadataInputs[paths.metadataName(file)] = inputs[file] = null;
  }
  for (const directory of [...ancestors].sort()) {
    for (const name of ["package.json", "tsconfig.json"]) {
      const file = path.join(directory, name);
      metadataInputs[paths.metadataName(file)] = inputs[file] =
        await skippedDigest(paths, file, inputs);
    }
  }
  const { vacancies, limited } = paths.lookups;
  for (const file of [...vacancies, ...limited].sort())
    metadataInputs[paths.metadataName(file)] = inputs[file] = null;
  return { directories, lookups };
}

/**
 * The digest of a manifest or a configuration. A link that the operating system cannot follow
 * gives `null`, and the lookups of the request keep it, so no reuse check accepts the compile.
 */
export async function skippedDigest(
  paths: ModulePaths,
  file: string,
  inputs: Readonly<Record<string, string | null>> = {},
): Promise<string | null> {
  try {
    return await metadataDigest(file, inputs);
  } catch (error) {
    if (!skippedMetadata(error)) throw error;
    paths.lookups.loop(file);
    return null;
  }
}

export async function directorySnapshots(
  directories: Iterable<string>,
  listed = loadable,
) {
  const snapshots = new Map<string, string[]>();
  let remaining = FRAME_LIMIT / 2;
  for (const directory of [...directories].sort()) {
    const names = await directoryFiles(directory, remaining, listed);
    remaining -= Buffer.byteLength(JSON.stringify(names));
    snapshots.set(directory, names);
  }
  return snapshots;
}

/** Map metadata through existing ancestor links, including missing candidates. */
export async function metadataPath(
  paths: ModulePaths,
  file: string,
): Promise<string> {
  const canonical = await canonicalCandidate(file, skippedMetadata);
  return paths.location(canonical.file).file;
}

export interface CanonicalCandidate {
  file: string;
  missing: boolean;
}

export interface ModulePathOptions {
  mappedTargetHint: true;
  selected?: CanonicalCandidate;
  /** Hear each target of the workspace source rule, and whether it is configured. */
  workspaceTarget?: (file: string, configured: boolean) => void;
}

export async function canonicalCandidate(
  file: string,
  absent = missingFile,
): Promise<CanonicalCandidate> {
  let ancestor = file;
  const suffix: string[] = [];
  for (;;) {
    try {
      const real = await fs.promises.realpath(ancestor);
      return { file: path.join(real, ...suffix), missing: suffix.length > 0 };
    } catch (error) {
      const parent = path.dirname(ancestor);
      if (!absent(error) || parent === ancestor) throw error;
      suffix.unshift(path.basename(ancestor));
      ancestor = parent;
    }
  }
}
