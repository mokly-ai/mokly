import fs from "node:fs";
import path from "node:path";

import type { CompiledGeneration } from "../generated/sidecar/CompiledGeneration.js";

import { LinkRoutes } from "./link-routes.js";
import type { ModulePaths } from "./module-paths.js";
import { previewModules, storybookCandidates } from "./storybook-folders.js";

/**
 * The paths through a symbolic link by which a compile reads the preview files, and the `main.*`
 * files of the Storybook folders that `mains` names. A folder that also selects the file without
 * the link has no path.
 */
export function storybookFileLinks(
  paths: ModulePaths,
  previews: CompiledGeneration["storybookPreviews"],
  mains: Readonly<Record<string, unknown>> = {},
): string[] {
  const routes = new LinkRoutes(paths);
  const links = (folder: string, name: "main" | "preview") => {
    const files = storybookCandidates(folder, name).map((file) =>
      path.resolve(paths.sourceRoot, file),
    );
    const file = files.find((file) => fs.existsSync(file));
    return file === undefined
      ? []
      : routes.of([folder, name], fs.realpathSync.native(file), () => files);
  };
  return [
    ...previewModules(previews).flatMap(([folder]) => links(folder, "preview")),
    ...Object.keys(mains).flatMap((folder) => links(folder, "main")),
  ].map((link) => paths.name(link));
}
