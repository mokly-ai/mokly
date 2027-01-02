import fs from "node:fs";
import path from "node:path";

import type { ViteEnvInput } from "../generated/sidecar/ViteEnvInput.js";

import { ruleFiles } from "./ignored-files.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, logical, sourceFile } from "./path-scope.js";
import { readWorkingFile, workingReads } from "./working-tree-reads.js";

/**
 * The files of the working tree that decided the load of each file, by its real path. The files that
 * refused a load belong to its importer.
 */
const evidence = new Map<string, Set<string>>();
/** The names of the files in whose place each importer on the base got another file or an error. */
const replaced = new Map<string, Set<string>>();
let decisions = 0;

/** A number that changes with each new file that decided a load of this process. */
export function decisionsSince(): number {
  return decisions;
}

/** Keep `files` and the ignore files for `file`, which decided about a load of `owner` or by it. */
export function keepEvidence(
  paths: ModulePaths,
  owner: string,
  file: string,
  files: readonly string[],
): void {
  const decided = [...files, ...ruleFiles(repositoryRoot(paths, file)!, file)];
  decided.forEach(readWorkingFile);
  add(evidence, owner, decided);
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
      const name = workingName(paths, file);
      if (digest !== null && name) loads[name] = digest;
    }
  return loads;
}

/** The state of each file of the working tree that decided a load of this process. */
export function workingInputs(paths: ModulePaths): ViteEnvInput[] {
  return workingReads().map(([file, digest]) => ({
    name: workingName(paths, file) ?? path.basename(file),
    file,
    digest,
    working: true,
    render: false,
  }));
}

/**
 * The names of the files in whose place the base got another file or an error for `importers`, and
 * for each importer that is `callerless`.
 */
export function replacedFiles(
  importers: Iterable<string>,
  callerless: (importer: string) => boolean,
): string[] {
  if (!replaced.size) return [];
  const known = new Set([...importers].map(realFile));
  return [...replaced]
    .filter(([importer]) => known.has(importer) || callerless(importer))
    .flatMap(([, names]) => [...names]);
}

/** The private name of a repository file of the installation, as the core writes it. */
function workingName(paths: ModulePaths, file: string): string | undefined {
  const index = paths.repositoryRoots.findIndex((root) => inside(root, file));
  return index < 0
    ? undefined
    : `node_modules/.mokly-roots/linked/${index}/${logical(paths.repositoryRoots[index]!, file)}`;
}

/** Keep the name of a file in whose place an importer on the base gets another file or an error. */
export function keepReplaced(importer: string, name: string): void {
  add(replaced, importer, [name]);
}

function add(
  map: Map<string, Set<string>>,
  key: string,
  values: readonly string[],
): void {
  const known = map.get(key) ?? new Set();
  const { size } = known;
  for (const value of values) known.add(value);
  decisions += known.size - size;
  map.set(key, known);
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
