import path from "node:path";

import type { ModuleResolution } from "../generated/sidecar/ModuleResolution.js";

/** The configured loaders that reach esbuild; Mokly loads the others itself. */
export function nativeLoaders(
  settings: ModuleResolution,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(settings.loaders).filter(
      ([extension, loader]) =>
        loader !== "file" &&
        extension !== ".css" &&
        extension !== ".module.css",
    ),
  );
}

export function resolutionOptions(root: string, settings: ModuleResolution) {
  return {
    alias: settings.aliases,
    nodePaths: settings.packageRoots.map((directory) => {
      const absolute = path.resolve(root, directory);
      return path.basename(absolute) === "node_modules"
        ? absolute
        : path.join(absolute, "node_modules");
    }),
    ...(settings.conditions && { conditions: settings.conditions }),
    ...(settings.mainFields.length ? { mainFields: settings.mainFields } : {}),
    ...(settings.resolveExtensions.length
      ? { resolveExtensions: settings.resolveExtensions }
      : {}),
  };
}
