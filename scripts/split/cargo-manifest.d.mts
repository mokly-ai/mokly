/** The public data that the Cargo.toml filter reads. */
export interface CargoManifestRules {
  /** Every file of the copy, as a repository path. */
  readonly publicFiles: readonly string[];
  /**
   * The dependency keys that the public members use. Without it, every entry
   * that is not a `path` entry stays.
   */
  readonly usedKeys?: ReadonlySet<string>;
  /**
   * The package names of the public Cargo.lock. Without it, every profile
   * section stays.
   */
  readonly lockedPackages?: ReadonlySet<string>;
}

/** A filtered Cargo.toml, and a warning for each comment block that it dropped. */
export interface FilteredCargoManifest {
  readonly text: string;
  readonly warnings: readonly string[];
}

/**
 * Filter the root Cargo.toml for the public copy, and keep each line that the
 * filter does not drop. Throw on text that the filter cannot read safely.
 */
export function filterCargoManifest(
  text: string,
  rules: CargoManifestRules,
): FilteredCargoManifest;

/** Each `path` value of a manifest: a `path` key, or the `path` of an inline table. */
export function manifestPaths(text: string): string[];
