import fs from "node:fs/promises";
import path from "node:path";

import { missingFile } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import { packageDirectories } from "./package-lookup.js";
import { inside } from "./path-scope.js";
import { bareSpecifier, packageName } from "./specifier.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteFile } from "./vite-urls.js";

/** Share only alias lookup across folder graphs. */
export class ViteOwnerAliases {
  private readonly owners = new Map<string, ViteLookup | null>();

  add(parent: string, lookup: ViteLookup): void {
    this.owners.set(parent, this.owners.has(parent) ? null : lookup);
  }

  async resolve(lookup: ViteLookup, source: string, importer?: string) {
    const file = importer && viteFile(importer);
    const { paths } = lookup;
    if (!file || !paths.repositoryOwned(file) || source.includes("\0")) return;
    const workspace = paths.workspace.package(file);
    if (!workspace) return;
    const owner = this.owner(workspace.root, paths.sourceRoot);
    if (
      !owner ||
      owner === lookup ||
      !owner.aliases.some(({ find }) =>
        typeof find === "string"
          ? source === find || source.startsWith(find + "/")
          : new RegExp(find).test(source),
      )
    )
      return;
    const name = namedPackage(source);
    if (
      name &&
      ((workspace.name === name && workspace.selfReference) ||
        (await hasInstalledPackage(paths, path.dirname(file), name)))
    )
      return;
    return owner.aliased(source, importer);
  }

  private owner(directory: string, root: string) {
    for (;;) {
      const owner = this.owners.get(directory);
      // A null entry marks an equal-depth tie and ends the search.
      if (owner !== undefined || directory === root) return owner;
      directory = path.dirname(directory);
    }
  }
}

function namedPackage(source: string): string | undefined {
  if (!bareSpecifier(source) || path.isAbsolute(source)) return;
  const name = packageName(source.split(/[?#]/, 1)[0]!);
  if (
    !name ||
    name.includes("\\") ||
    (name.startsWith("@") && !/^@[^/]+\/[^/]+$/.test(name)) ||
    name.split("/").some((part) => part === "." || part === "..")
  )
    return;
  return name;
}

async function hasInstalledPackage(
  paths: ModulePaths,
  directory: string,
  name: string,
): Promise<boolean> {
  const candidates = new Set([
    ...packageDirectories(paths, name, directory),
    ...paths.dependencyRoots.map((root) => path.join(root, name)),
  ]);
  for (const candidate of candidates) {
    if (
      !inside(paths.sourceRoot, candidate) &&
      !paths.dependencyDirectory(candidate)
    )
      continue;
    paths.lookupDirectories.add(candidate);
    paths.lookupDirectories.add(path.dirname(candidate));
    const manifest = path.join(candidate, "package.json");
    paths.lookupFiles.add(manifest);
    const info = await fs.stat(manifest).catch((error: unknown) => {
      if (!missingFile(error)) throw error;
    });
    if (info?.isFile()) return true;
  }
  return false;
}
