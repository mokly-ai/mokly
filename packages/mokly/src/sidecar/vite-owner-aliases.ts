import fs from "node:fs/promises";
import path from "node:path";

import { missingFile } from "./file-digests.js";
import { recordLookupDirectory } from "./lookup-places.js";
import type { ModulePaths } from "./module-paths.js";
import { packageDirectories } from "./package-lookup.js";
import { skippedDigest } from "./resolution-inputs.js";
import type { LookupRecord } from "./resolution-lookups.js";
import { namedPackage } from "./specifier.js";
import { viteLookupInput } from "./vite-lookup-paths.js";
import { aliasMatches } from "./vite-plugin-lookup.js";
import type { ViteLookup } from "./vite-resolution.js";
import { viteFile } from "./vite-urls.js";

export type ViteAliasScope = Pick<ViteLookup, "aliases" | "aliased">;
type Owner = ViteAliasScope | (() => Promise<ViteAliasScope>);

/** Share only alias lookup across folder graphs. */
export class ViteOwnerAliases {
  private readonly owners = new Map<string, Owner | null>();
  private readonly apps = new Map<ViteLookup, string>();

  /** Add the graph of the Storybook folder whose parent is `parent`. */
  async add(parent: string, lookup: Owner): Promise<void> {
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
    const selected = await this.owner(workspace.root, paths.sourceRoot);
    if (!selected || selected === lookup) return;
    const owner = typeof selected === "function" ? await selected() : selected;
    if (!owner.aliases.some(({ find }) => aliasMatches(find, source))) return;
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

async function hasInstalledPackage(
  { paths }: ViteLookup,
  directory: string,
  name: string,
): Promise<boolean> {
  const candidates = new Set([
    ...packageDirectories(paths, name, directory),
    ...paths.dependencyRoots.map((root) => path.join(root, name)),
  ]);
  for (const candidate of candidates) {
    if (!viteLookupInput(paths, candidate)) continue;
    recordLookupDirectory(paths, candidate);
    recordLookupDirectory(paths, path.dirname(candidate));
    const manifest = path.join(candidate, "package.json");
    const digest = await skippedDigest(paths, manifest);
    if (!paths.lookups.manifest(manifest, digest))
      throw changedManifest(paths, manifest);
    if (digest !== null) return true;
  }
  return false;
}

/** Check the original lookup through the requested path, including through links. */
export async function verifyOwnerAliasManifests({
  paths,
}: ViteLookup): Promise<void> {
  for (const [manifest, digest] of paths.lookups.manifests)
    if ((await skippedDigest(paths, manifest)) !== digest)
      throw changedManifest(paths, manifest);
}

/** Give the request the lookups of a result that it uses without a new lookup. */
export function keepViteLookups(paths: ModulePaths, kept: LookupRecord): void {
  const changed = paths.lookups.merge(kept);
  if (changed !== undefined) throw changedManifest(paths, changed);
}

function changedManifest(paths: ModulePaths, manifest: string): Error {
  return new Error(
    `${paths.metadataName(manifest)} changed during Vite compilation`,
  );
}
