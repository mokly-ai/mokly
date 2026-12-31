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
  const files = (folder: string, name: "main" | "preview") =>
    storybookCandidates(folder, name).map((file) =>
      path.resolve(paths.sourceRoot, file),
    );
  const links = (folder: string, name: "main" | "preview", selected: string) =>
    routes.of([folder, name], selected, () => files(folder, name));
  return [
    ...previewModules(previews).flatMap(([folder, file]) =>
      links(folder, "preview", path.resolve(paths.sourceRoot, file)),
    ),
    ...Object.keys(mains).flatMap((folder) => {
      const file = files(folder, "main").find((file) => fs.existsSync(file));
      return file === undefined
        ? []
        : links(folder, "main", fs.realpathSync.native(file));
    }),
  ].map((link) => paths.name(link));
}
