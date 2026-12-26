import { failedLookups } from "./failed-lookups.js";
import type { FailedLookups } from "./failed-lookups.js";
import { missingFile } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import { loadedModulePaths, readEvidence } from "./postcss-evidence.js";
import { absentCandidates } from "./postcss-relative-source.js";
import {
  loadedFiles,
  nodeLoadedFiles,
  repositoryModule,
} from "./postcss-resolution.js";

/**
 * The files whose change can repair a failed PostCSS request. As in the inventory of
 * a good request, the files of the installed packages are no inputs.
 */
export function postcssLookups(
  paths: ModulePaths,
  error: unknown,
): FailedLookups {
  const { sourceRoot } = paths;
  const { modules, reads } = readEvidence([
    ...paths.resolvedDependencies,
    ...loadedFiles(sourceRoot),
    ...nodeLoadedFiles(sourceRoot, loadedModulePaths()).keys(),
  ]);
  return failedLookups(paths, {
    read: [...modules, ...reads.map(({ path }) => path)].filter((file) =>
      repositoryModule(sourceRoot, file),
    ),
    absent: [...absentCandidates(), ...missingReads(error)],
  });
}

/** The files that a plugin tried to read, from the system errors of a failure. */
function* missingReads(error: unknown): Generator<string> {
  const seen = new Set<unknown>();
  while (error instanceof Error && !seen.has(error)) {
    seen.add(error);
    if (missingFile(error) && "path" in error && typeof error.path === "string")
      yield error.path;
    error = error.cause;
  }
}
