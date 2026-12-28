import path from "node:path";

import type { ImportKind } from "esbuild";

import type { ImportPlace, ImportPlaces } from "./import-places.js";
import type { PackageJson } from "./package-json.js";
import type { PhysicalInputs } from "./physical-inputs.js";
import type { PnpLocations } from "./pnp-locations.js";
import type { LookupRequest } from "./resolution-request.js";
import { namedPackage, packageName } from "./specifier.js";

/** A part such as `__virtual__/name-virtual-1/2/`: the number says how many folders it leaves. */
const virtualPart =
  /(^|[/\\])(?:__virtual__|\$\$virtual)[/\\][^/\\]+[/\\](\d+)(?=[/\\]|$)/;

/**
 * The folder on disk of a package location, or nothing for a package in an archive.
 * Yarn shows virtual folders and archives only to a process with its own file system.
 */
function diskFolder(directory: string): string | undefined {
  const folder = path.resolve(
    directory.replace(
      virtualPart,
      (_, start: string, levels: string) =>
        start + "../".repeat(Number(levels)),
    ),
  );
  return /\.zip[/\\]/.test(folder) ? undefined : folder;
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
    if (!this.pnp.file || !namedPackage(name)) return;
    for (const root of this.pnp.roots(packageName(name), directory)) {
      const pkg = root.reachable ? diskFolder(root.directory) : undefined;
      if (pkg && this.inputs.canonicalDirectory(pkg, false))
        yield this.places.inPackage(pkg, manifestOf(pkg), name, kind);
    }
    if (installed) yield this.places.packages(name, directory, kind);
  }
}
