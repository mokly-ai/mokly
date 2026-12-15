import path from "node:path";

import { bareSpecifier } from "./specifier.js";
import type { WorkspaceSources } from "./workspace-sources.js";

/**
 * A module outside the source root, the repository mapping, and the selected
 * dependency roots. `ModulePaths.name` throws it, so that a lookup can tell
 * this boundary from other failures.
 */
export class OutsideRootsError extends Error {
  constructor(file: string) {
    super(
      `module ${path.basename(file)} is outside sourceRoot and selected dependency roots`,
    );
  }
}

export function missingModulePath(
  target: { file: string; name: string },
  specifier: string | undefined,
  packageTarget: string | undefined,
  workspace: WorkspaceSources,
): Error {
  const hintTarget =
    packageTarget ??
    (specifier && bareSpecifier(specifier) && !path.isAbsolute(specifier)
      ? target.file
      : undefined);
  const pkg = hintTarget && workspace.overrideHint(hintTarget);
  const message = `module ${target.name} has no source in this side`;
  return new Error(
    pkg === undefined
      ? message
      : `${message}; set moduleResolution.sourcePackages for ${pkg}`,
  );
}
