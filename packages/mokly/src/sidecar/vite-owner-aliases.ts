import fs from "node:fs/promises";
import path from "node:path";

import { fileDigest, missingFile } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import { packageDirectories } from "./package-lookup.js";
import { inside } from "./path-scope.js";
import { bareSpecifier, packageName } from "./specifier.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteFile } from "./vite-urls.js";

/** Share only alias lookup across folder graphs. */
export class ViteOwnerAliases {
  private readonly owners = new Map<string, ViteLookup | null>();
  private readonly apps = new Map<ViteLookup, string>();

  /** Add the graph of the Storybook folder whose parent is `parent`. */
  async add(parent: string, lookup: ViteLookup): Promise<void> {
    parent = await fs.realpath(parent);
    this.owners.set(parent, this.owners.has(parent) ? null : lookup);
  }

  /**
   * Add the graph of the app setup of the base folder `base`. It owns no
   * workspace package, and it applies no owner aliases to a file of the
   * workspace package that holds `base`.
   */
  async app(base: string, lookup: ViteLookup): Promise<void> {
    this.apps.set(lookup, await existingPath(base));
  }

  async resolve(lookup: ViteLookup, source: string, importer?: string) {
    const file = importer && viteFile(importer);
    const { paths } = lookup;
    if (!file || !paths.repositoryOwned(file) || source.includes("\0")) return;
    const workspace = paths.workspace.package(file);
    if (!workspace) return;
    const base = this.apps.get(lookup);
    if (
      base !== undefined &&
      paths.workspace.package(path.join(base, "package.json"))?.root ===
        workspace.root
    )
      return;
    const owner = await this.owner(workspace.root, paths.sourceRoot);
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
        (await hasInstalledPackage(lookup, path.dirname(file), name)))
    )
      return;
    return owner.aliased(source, importer);
  }

  private async owner(directory: string, root: string) {
    directory = await fs.realpath(directory);
    for (;;) {
      const owner = this.owners.get(directory);
      // A null entry marks an equal-depth tie and ends the search.
      if (owner !== undefined || directory === root) return owner;
      const parent = path.dirname(directory);
      if (parent === directory) return;
      directory = parent;
    }
  }
}

/** The real path of a folder, or the folder itself when it does not exist. */
async function existingPath(folder: string): Promise<string> {
  try {
    return await fs.realpath(folder);
  } catch (error) {
    if (missingFile(error)) return folder;
    throw error;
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
  { paths, ownerAliasManifests }: ViteLookup,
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
    const digest = await fileDigest(manifest);
    const prior = ownerAliasManifests.get(manifest);
    if (prior !== undefined && prior !== digest)
      throw changedManifest(paths, manifest);
    ownerAliasManifests.set(manifest, digest);
    if (digest !== null) return true;
  }
  return false;
}

/** Check the original lookup through the requested path, including through links. */
export async function verifyOwnerAliasManifests({
  paths,
  ownerAliasManifests,
}: ViteLookup): Promise<void> {
  for (const [manifest, digest] of ownerAliasManifests)
    if ((await fileDigest(manifest)) !== digest)
      throw changedManifest(paths, manifest);
}

function changedManifest(paths: ModulePaths, manifest: string): Error {
  return new Error(
    `${paths.metadataName(manifest)} changed during Vite compilation`,
  );
}
