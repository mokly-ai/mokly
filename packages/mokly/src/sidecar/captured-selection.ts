import path from "node:path";

import type { ImportKind } from "esbuild";

import { CapturedFiles } from "./captured-files.js";
import type { CapturedFile } from "./captured-files.js";
import type { ConfigInputs } from "./config-inputs.js";
import {
  extensionOrders,
  folderCandidateOrder,
} from "./folder-candidate-order.js";
import type { FolderTarget } from "./folder-candidates.js";
import { mappedPaths } from "./mapped-paths.js";
import type { ModulePaths } from "./module-paths.js";
import { importerDirectory } from "./package-directory.js";
import {
  bundleSelection,
  packageExportTarget,
} from "./package-export-target.js";
import type { PackageJson } from "./package-json.js";
import { nearestPackage, packageDirectories } from "./package-lookup.js";
import type { PhysicalInputs } from "./physical-inputs.js";
import type { PnpLocations } from "./pnp-locations.js";
import type { LookupRequest } from "./resolution-request.js";
import { resolutionOptions } from "./resolution.js";
import { bareSpecifier, namedPackage, packageName } from "./specifier.js";

/** The next path of a lookup, or `undefined` where the capture gives no order. */
type Candidates = Generator<string | undefined, void>;

/**
 * Compare the module that esbuild selected with the files that the capture saw.
 * esbuild takes the first present candidate, so a captured file before the
 * selected module proves that both saw different files. A lookup without a
 * known order proves nothing.
 */
export class CapturedSelection {
  private readonly orders;
  private readonly files: CapturedFiles;
  /** Each compared lookup. Many modules of one folder import the same path. */
  private readonly compared = new Set<string>();

  constructor(
    private readonly inputs: PhysicalInputs,
    private readonly paths: ModulePaths,
    private readonly configs: ConfigInputs,
    private readonly pnp: PnpLocations,
  ) {
    this.orders = extensionOrders(paths.settings);
    this.files = new CapturedFiles(inputs);
  }

  /** Whether a captured file precedes the selected module in the same lookup. */
  contradicts(
    request: LookupRequest,
    kind: ImportKind,
    selected: string,
  ): boolean {
    const { name, directory } = request;
    const lookup = [name, directory, kind, selected].join("\0");
    if (this.compared.has(lookup)) return false;
    this.compared.add(lookup);
    let earlier = false;
    for (const file of this.candidates(request, kind)) {
      if (file === undefined) return false;
      if (file === selected) return earlier;
      const found = this.files.file(file);
      if (found === undefined) return false;
      if (found === null) continue;
      const reached = this.reaches(file, found, selected);
      if (reached === undefined) return false;
      if (reached) return earlier;
      earlier = true;
    }
    return false;
  }

  /** Mokly replaces a built workspace file with its source. */
  private reaches(
    file: string,
    { entry, target }: CapturedFile,
    selected: string,
  ): boolean | undefined {
    if (target === selected) return true;
    try {
      if (this.paths.location(target).mapped) return undefined;
    } catch {
      return undefined;
    }
    return [file, entry, target].some(
      (built) => this.paths.workspace.remapped.get(built) === selected,
    );
  }

  private *candidates(
    { name, directory }: LookupRequest,
    kind: ImportKind,
  ): Candidates {
    if (/[?#%*]/.test(name)) return;
    if (/^\.\.?(?:\/|$)/.test(name)) {
      if (name.includes("\\")) return;
      const base = path.resolve(directory, name);
      const folder = /(?:^|\/)\.{0,2}$/.test(name);
      yield* this.target({ base, exact: false }, kind, folder);
      return;
    }
    const absolute = path.isAbsolute(name);
    if (
      absolute
        ? /[\\/]$/.test(name)
        : !bareSpecifier(name) ||
          /\\|\/(?:\.{0,2}\/|\.{1,2}$)/.test(name) ||
          importerDirectory(this.paths, name, directory) !== directory
    )
      return;
    const [config, variant] = this.configs.scope(directory);
    if (!config || variant) return;
    for (const base of mappedPaths(config, name, "selected"))
      if (!/\.d\.ts$/i.test(base))
        yield* this.target({ base, exact: false }, kind);
    if (absolute) {
      yield* this.target({ base: path.resolve(name), exact: false }, kind);
      return;
    }
    if (config.baseUrl) {
      const base = path.resolve(config.baseUrl, name);
      yield* this.target({ base, exact: false }, kind);
    }
    if (!this.pnp.file && namedPackage(name))
      yield* this.packages(name, directory, kind);
  }

  private *packages(
    name: string,
    directory: string,
    kind: ImportKind,
  ): Candidates {
    const identifier = packageName(name);
    const subpath = "." + name.slice(identifier.length);
    const own = nearestPackage(this.inputs, directory, false, false, true);
    if (
      own?.manifest.values("name")[0] === identifier &&
      own.manifest.values("exports").length
    ) {
      yield* this.exported(own.directory, own.manifest, subpath, kind);
      return;
    }
    for (const pkg of packageDirectories(this.paths, name, directory)) {
      const manifest = this.inputs.capturedPackage(
        path.join(pkg, "package.json"),
      );
      if (manifest?.values("exports").length) {
        yield* this.exported(pkg, manifest, subpath, kind);
        return;
      }
      yield* this.target(
        { base: path.resolve(pkg, subpath), exact: false },
        kind,
      );
    }
  }

  private *exported(
    pkg: string,
    manifest: PackageJson,
    subpath: string,
    kind: ImportKind,
  ): Candidates {
    if (subpath.endsWith("/")) return;
    const target = packageExportTarget(
      pkg,
      manifest.values("exports")[0],
      subpath,
      bundleSelection(
        resolutionOptions(this.paths.sourceRoot, this.paths.settings),
        kind,
      ).conditions,
    );
    if (target) yield* this.target(target, kind);
  }

  private *target(
    target: FolderTarget,
    kind: ImportKind,
    folder = false,
  ): Candidates {
    const manifest = this.inputs.capturedPackage(
      path.join(target.base, "package.json"),
    );
    if (manifest === undefined && !target.exact) {
      yield undefined;
      return;
    }
    yield* folderCandidateOrder(
      { ...target, manifest: manifest ?? undefined, kind, folder },
      this.paths.settings.mainFields,
      this.orders,
    );
  }
}
