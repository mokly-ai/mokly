import path from "node:path";

import type { ImportKind } from "esbuild";

import type { ImportPlace, ImportPlaces } from "./import-places.js";
import type { PackageJson } from "./package-json.js";
import type { PhysicalInputs } from "./physical-inputs.js";
import type { PnpLocations } from "./pnp-locations.js";
import type { LookupRequest } from "./resolution-request.js";
import { namedPackage, packageName } from "./specifier.js";

/**
 * Yarn shows an archive and a virtual package as folders, but only to a process
 * with its own file system. So evidence of a file there does not stay current.
 */
function shownByYarn(directory: string, state: string): boolean {
  return path
    .relative(path.dirname(state), directory)
    .split(path.sep)
    .some((name) => /\.zip$|^(?:__|\$\$)virtual(?:__)?$/.test(name));
}

/**
 * The places of a package import under Yarn PnP. The state does not prove which
 * package esbuild selects, so each package that it can select is a lookup of its own.
 */
export class PnpPlaces {
  constructor(
    private readonly inputs: PhysicalInputs,
    private readonly pnp: PnpLocations,
    private readonly places: ImportPlaces,
  ) {}

  /**
   * `installed` adds the `node_modules` packages. esbuild uses them for an importer
   * that the state does not hold. `manifestOf` records the manifest of a folder.
   */
  *of(
    { name, directory }: LookupRequest,
    kind: ImportKind,
    installed: boolean,
    manifestOf: (directory: string) => PackageJson | undefined,
  ): Generator<Iterable<ImportPlace>> {
    const { file } = this.pnp;
    if (!file || !namedPackage(name)) return;
    for (const { directory: pkg, reachable } of this.pnp.roots(
      packageName(name),
      directory,
    ))
      if (
        reachable &&
        !shownByYarn(pkg, file) &&
        this.inputs.canonicalDirectory(pkg, false)
      )
        yield this.places.inPackage(pkg, manifestOf(pkg), name, kind);
    if (installed) yield this.places.packages(name, directory, kind);
  }
}
