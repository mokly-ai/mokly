import fs from "node:fs";

import type { ViteEnvInput } from "../generated/sidecar/ViteEnvInput.js";

import { ruleFiles } from "./ignored-files.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, logical, sourceFile } from "./path-scope.js";
import { readWorkingFile, workingReads } from "./working-tree-reads.js";

/** The files of the working tree that decided the load of each file, by its real path. */
const evidence = new Map<string, readonly string[]>();
/** The files of the working tree in whose place the base got another file or an error. */
const replaced = new Set<string>();

/** Keep the files that decided that the base loads `file`, which is of either side. */
export function keepEvidence(
  paths: ModulePaths,
  file: string,
  compared: readonly string[],
): void {
  const root = repositoryRoot(paths, compared[0]!)!;
  const files = [...compared, ...ruleFiles(root, compared[0]!)];
  files.forEach(readWorkingFile);
  evidence.set(file, files);
}

/**
 * The files of the working tree that decided the loads of `files`, with their digests. The core
 * finds each one by the name of its repository root.
 */
export function workingLoads(
  paths: ModulePaths,
  files: Iterable<string>,
): Record<string, string> {
  const loads: Record<string, string> = {};
  if (!evidence.size) return loads;
  for (const loaded of files)
    for (const file of evidence.get(realFile(loaded)) ?? []) {
      const digest = readWorkingFile(file);
      if (digest !== null) loads[workingName(paths, file)] = digest;
    }
  return loads;
}

/** The state of each file of the working tree that decided a load of this process. */
export function workingInputs(paths: ModulePaths): ViteEnvInput[] {
  return workingReads().map(([file, digest]) => ({
    name: workingName(paths, file),
    file,
    digest,
    working: true,
    render: false,
  }));
}

/** The names of the files in whose place the base got another file or an error. */
export function replacedFiles(): readonly string[] {
  return [...replaced];
}

/** The private name of a repository file of the installation, as the core writes it. */
function workingName(paths: ModulePaths, file: string): string {
  const index = paths.repositoryRoots.findIndex((root) => inside(root, file));
  return `node_modules/.mokly-roots/linked/${index}/${logical(paths.repositoryRoots[index]!, file)}`;
}

/** Keep the name of a file in whose place the base gets another file or an error. */
export function keepReplaced(root: string, file: string): void {
  replaced.add(logical(root, file));
}

/** The repository root of a file of the working tree that no installation holds. */
export function repositoryRoot(
  paths: ModulePaths,
  file: string,
): string | undefined {
  return paths.repositoryRoots.find((root) => sourceFile(root, file));
}

export function realFile(file: string): string {
  return fs.existsSync(file) ? fs.realpathSync.native(file) : file;
}
