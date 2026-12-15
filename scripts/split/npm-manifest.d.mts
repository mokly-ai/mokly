/** The public data that the package.json filter reads. */
export interface PackageManifestCopy {
  /** Every tracked file of the source, as a repository path. */
  readonly trackedFiles: readonly string[];
  /** Every file of the copy, as a repository path. */
  readonly publicFiles: readonly string[];
  /** The name in each public package.json below the root, by its folder. */
  readonly packageNames: ReadonlyMap<string, string>;
}

/** A filtered package.json, and a warning for each part that it dropped. */
export interface FilteredPackageManifest {
  readonly manifest: Readonly<Record<string, unknown>>;
  readonly warnings: readonly string[];
}

/**
 * Filter the root package.json for the public copy: its workspaces, the
 * workspace arguments of its scripts, and the scripts that name a private
 * path or run a dropped script.
 */
export function filterPackageManifest(
  manifest: unknown,
  copy: PackageManifestCopy,
): FilteredPackageManifest;
