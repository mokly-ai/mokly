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
import type { PackageJson } from "./package-json.js";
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
  /** The path whose files esbuild tries before the folder. An import that names a folder has none. */
  beside: string | undefined;
  /** Whether esbuild uses the same path. It uses an absolute path as written. */
  clean: boolean;
  /** The folders that a written path leaves again with `..`. All must exist to open it. */
  left: readonly string[];
}

/** An import that ends in a slash or a dot segment names only the folder. */
function namesFolder(name: string): boolean {
  return /(?:^|\/)\.{0,2}$/.test(name);
}

function joined(base: string, folder = false): ImportPlace {
  const beside = folder ? undefined : base;
  return { base, exact: false, beside, clean: true, left: [] };
}

/**
 * esbuild splits an absolute path as written, so it looks for `a/b/` as the file
 * `b` in the folder `a/b`. It then opens the written folder. Windows cleans the
 * path before it opens the folder, and other systems pass each written part.
 */
function written(file: string): ImportPlace {
  const base = path.resolve(file);
  const parts = file.replaceAll(path.sep, "/").split("/");
  if (base.replaceAll(path.sep, "/") === parts.join("/")) return joined(base);
  const name = parts.findLast((part) => part) ?? "";
  const directory = path.resolve(parts.slice(0, -1).join("/") + "/");
  return {
    base,
    exact: false,
    beside: namesFolder(name) ? undefined : path.join(directory, name),
    clean: false,
    left:
      path.sep === "/"
        ? parts.flatMap((part, index) =>
            part === ".."
              ? [path.resolve(parts.slice(0, index).join("/") + "/")]
              : [],
          )
        : [],
  };
}

/** Whether esbuild looks beside a stylesheet for an import that is written like a package. */
export function besideStyle(name: string, kind: ImportKind): boolean {
  return styleKinds.has(kind) && !path.isAbsolute(name);
}

/**
 * The places of one import in the order of esbuild 0.28.2. The state of Yarn PnP
 * does not prove which package esbuild selects, so `of` gives no package place
 * for it, and each package that `pnpPackages` gives is a lookup of its own.
 */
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

  /**
   * The places in each package that esbuild can select after the places of `of`.
   * `installed` adds the `node_modules` packages. esbuild uses them for an importer
   * that the state does not hold.
   */
  *pnpPackages(
    { name, directory }: LookupRequest,
    kind: ImportKind,
    installed: boolean,
  ): Generator<Iterable<ImportPlace>> {
    if (!this.pnp.file || !namedPackage(name)) return;
    const subpath = "." + name.slice(packageName(name).length);
    for (const { directory: pkg, reachable } of this.pnp.roots(
      packageName(name),
      directory,
    )) {
      // A package in an archive has no folder.
      if (!reachable || !this.inputs.canonicalDirectory(pkg, false)) continue;
      const manifest = this.inputs.packageJson(
        path.join(pkg, "package.json"),
        true,
        false,
        true,
      );
      yield this.inPackage(pkg, manifest, subpath, kind);
    }
    if (installed) yield this.packages(name, directory, kind);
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
      own?.manifest.first("name") === identifier &&
      ownExports !== undefined
    ) {
      yield* this.exported(own.directory, ownExports, subpath, kind);
      return;
    }
    for (const pkg of packageDirectories(this.paths, name, directory)) {
      const manifest = this.inputs.capturedPackage(
        path.join(pkg, "package.json"),
      );
      yield* this.inPackage(pkg, manifest ?? undefined, subpath, kind);
      if (usedExports(manifest ?? undefined) !== undefined) return;
    }
  }

  private *inPackage(
    pkg: string,
    manifest: PackageJson | undefined,
    subpath: string,
    kind: ImportKind,
  ): Generator<ImportPlace> {
    const exports = usedExports(manifest);
    if (exports === undefined) yield joined(path.resolve(pkg, subpath));
    else yield* this.exported(pkg, exports, subpath, kind);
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
    if (target) yield { ...target, beside: target.base, clean: true, left: [] };
  }
}
