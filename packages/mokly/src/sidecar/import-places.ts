import path from "node:path";

import type { ImportKind } from "esbuild";

import type { PathSettings } from "./config-inputs.js";
import type { FolderTarget } from "./folder-candidates.js";
import { usedPaths } from "./mapped-paths.js";
import type { ModulePaths } from "./module-paths.js";
import {
  bundleSelection,
  selectedExport,
  usedExports,
} from "./package-export-target.js";
import { nearestPackage, packageDirectories } from "./package-lookup.js";
import type { PhysicalInputs } from "./physical-inputs.js";
import type { PnpLocations } from "./pnp-locations.js";
import type { LookupRequest } from "./resolution-request.js";
import { resolutionOptions } from "./resolution.js";
import { namedPackage, packageName } from "./specifier.js";

/** esbuild looks beside a stylesheet before it looks for a package. */
const styleKinds: ReadonlySet<ImportKind> = new Set([
  "import-rule",
  "composes-from",
  "url-token",
]);

/** One place where esbuild looks for an import: a file, and then a folder. */
export interface ImportPlace extends FolderTarget {
  /** esbuild skips the files beside a folder whose written path ends in a slash. */
  folder: boolean;
  /** Whether esbuild uses the same path. It uses an absolute path as written. */
  clean: boolean;
}

/** An import that ends in a slash or a dot segment names only the folder. */
function namesFolder(name: string): boolean {
  return /(?:^|\/)\.{0,2}$/.test(name);
}

function joined(base: string, folder = false): ImportPlace {
  return { base, exact: false, folder, clean: true };
}

function written(file: string): ImportPlace {
  const base = path.resolve(file);
  const name = file.replaceAll(path.sep, "/");
  return {
    base,
    exact: false,
    folder: namesFolder(name),
    clean: base.replaceAll(path.sep, "/") === name,
  };
}

/** Whether esbuild looks beside a stylesheet for an import that is written like a package. */
export function besideStyle(name: string, kind: ImportKind): boolean {
  return styleKinds.has(kind) && !path.isAbsolute(name);
}

/** The places of one import in the order of esbuild 0.28.2, without Yarn PnP. */
export class ImportPlaces {
  constructor(
    private readonly inputs: PhysicalInputs,
    private readonly paths: ModulePaths,
    private readonly pnp: PnpLocations,
  ) {}

  *of(
    { name, directory }: LookupRequest,
    kind: ImportKind,
    config: PathSettings | undefined,
  ): Generator<ImportPlace> {
    const relative = /^\.\.?(?:\/|$)/.test(name);
    if (relative || besideStyle(name, kind))
      yield joined(path.resolve(directory, name), namesFolder(name));
    if (relative) return;
    if (config)
      for (const target of usedPaths(config, name)) yield written(target);
    if (path.isAbsolute(name)) {
      yield written(name);
      return;
    }
    if (config?.baseUrl) yield joined(path.resolve(config.baseUrl, name));
    if (!this.pnp.file && namedPackage(name))
      yield* this.packages(name, directory, kind);
  }

  private *packages(
    name: string,
    directory: string,
    kind: ImportKind,
  ): Generator<ImportPlace> {
    const identifier = packageName(name);
    const subpath = "." + name.slice(identifier.length);
    const own = nearestPackage(this.inputs, directory, false, false, true);
    const ownExports = usedExports(own?.manifest);
    if (
      own?.manifest.values("name")[0] === identifier &&
      ownExports !== undefined
    ) {
      yield* this.exported(own.directory, ownExports, subpath, kind);
      return;
    }
    for (const pkg of packageDirectories(this.paths, name, directory)) {
      const manifest = this.inputs.capturedPackage(
        path.join(pkg, "package.json"),
      );
      const exports = usedExports(manifest ?? undefined);
      if (exports !== undefined) {
        yield* this.exported(pkg, exports, subpath, kind);
        return;
      }
      yield joined(path.resolve(pkg, subpath));
    }
  }

  private *exported(
    pkg: string,
    exports: unknown,
    subpath: string,
    kind: ImportKind,
  ): Generator<ImportPlace> {
    if (subpath.endsWith("/")) return;
    const target = selectedExport(
      pkg,
      exports,
      subpath,
      bundleSelection(
        resolutionOptions(this.paths.sourceRoot, this.paths.settings),
        kind,
      ).conditions,
    );
    if (target) yield { ...target, folder: false, clean: true };
  }
}
