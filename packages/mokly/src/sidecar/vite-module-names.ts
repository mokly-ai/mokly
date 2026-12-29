import { inside, logical } from "./path-scope.js";
import { viteFile, viteModuleName } from "./vite-urls.js";
import { virtualModuleName } from "./vite-virtual-modules.js";

/** Names that both sides of a comparison give alike. */
export interface ViteModuleNames {
  /** The name of a file. It throws for a file outside each root. */
  name(file: string): string;
  /** The name of a module, with its query variant, also without a file. */
  module(id: string): string;
}

export function viteModuleNames(
  sourceRoot: string,
  dependencyRoots: readonly string[],
): ViteModuleNames {
  const folders = dependencyRoots.map((root, index): [string, string] => [
    root,
    `node_modules/${index ? `.mokly-roots/${index}/` : ""}`,
  ]);
  const roots = new Map([[sourceRoot, ""], ...folders]);
  const names: ViteModuleNames = {
    name(file) {
      const folder = folders.find(([root]) => inside(root, file));
      if (folder) return folder[1] + logical(folder[0], file);
      if (inside(sourceRoot, file)) return logical(sourceRoot, file);
      throw new Error("module is outside sourceRoot");
    },
    module: (id) =>
      viteFile(id) ? viteModuleName(names, id) : virtualModuleName(id, roots),
  };
  return names;
}
