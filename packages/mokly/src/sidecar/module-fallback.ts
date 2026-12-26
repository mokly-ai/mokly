import path from "node:path";

import type { ImportKind } from "esbuild";

import { besideCandidates, extensionOrders } from "./folder-candidate-order.js";
import type { ModulePaths } from "./module-paths.js";
import { packageDirectories } from "./package-lookup.js";
import type { PackageScope } from "./package-scope.js";
import { inside } from "./path-scope.js";
import { bareSpecifier, packageName } from "./specifier.js";

/** Whether esbuild can have moved a native import to the index file of its folder. */
export class ModuleFallback {
  private readonly orders;

  constructor(
    private readonly paths: ModulePaths,
    private readonly scope: PackageScope,
  ) {
    this.orders = extensionOrders(paths.settings);
  }

  async possible(
    name: string,
    directory: string,
    kind: ImportKind,
    file: string,
  ): Promise<boolean> {
    if (this.paths.settings.mainFields.length || kind === "require-call")
      return false;
    if (
      path.basename(file).startsWith("index.") &&
      (await this.scope.moduleFallback(file))
    )
      return true;
    for (const folder of this.folders(name, directory, kind, file))
      if (await this.scope.moduleFallback(file, folder)) return true;
    return false;
  }

  /** The folders that an import can name, without a folder that a file beside it hides. */
  private folders(
    name: string,
    directory: string,
    kind: ImportKind,
    file: string,
  ): string[] {
    if (!bareSpecifier(name)) {
      const base = path.resolve(directory, name);
      for (const beside of besideCandidates(
        { base, exact: false, kind },
        this.orders,
      ))
        if (beside === file) return [];
      return [base];
    }
    const subpath = "." + name.slice(packageName(name).length);
    const folders = [...packageDirectories(this.paths, name, directory)].map(
      (pkg) => path.resolve(pkg, subpath),
    );
    // A package without links holds its own files, so the other folders need no read.
    const holding = folders.filter((folder) => inside(folder, file));
    return holding.length ? holding : folders;
  }
}
