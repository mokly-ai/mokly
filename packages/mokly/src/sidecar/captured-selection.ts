import path from "node:path";

import type { ImportKind } from "esbuild";

import { CapturedFiles } from "./captured-files.js";
import type { CapturedFile } from "./captured-files.js";
import type { ConfigInputs } from "./config-inputs.js";
import {
  besideCandidates,
  extensionOrders,
  insideCandidates,
} from "./folder-candidate-order.js";
import type { FolderTarget } from "./folder-candidates.js";
import { cleanPath, usedPaths } from "./mapped-paths.js";
import type { ModulePaths } from "./module-paths.js";
import { importerDirectory } from "./package-directory.js";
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
import {
  bareSpecifier,
  namedPackage,
  namesFolder,
  packageName,
} from "./specifier.js";

/** The next path of a lookup, or `undefined` where the capture gives no order. */
type Candidates = Generator<string | undefined, void>;

/** esbuild looks beside a stylesheet before it looks for a package. */
export const styleKinds: ReadonlySet<ImportKind> = new Set([
  "import-rule",
  "composes-from",
  "url-token",
]);

/** One import, and which of the two results of a `module` folder it gets. */
interface Selection {
  kind: ImportKind;
  first: "module" | "index";
}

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
    return (
      this.preceded(request, { kind, first: "module" }, selected) &&
      this.preceded(request, { kind, first: "index" }, selected)
    );
  }

  private preceded(
    request: LookupRequest,
    selection: Selection,
    selected: string,
  ): boolean {
    let earlier = false;
    for (const file of this.candidates(request, selection)) {
      if (file === selected) return earlier;
      const found = file === undefined ? undefined : this.files.file(file);
      if (found === null) continue;
      const reached =
        file && found ? this.reaches(file, found, selected) : undefined;
      if (reached) return earlier;
      // An unknown path can be the selected module, but not after an earlier file.
      if (reached === undefined && !earlier) return false;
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
    selection: Selection,
  ): Candidates {
    if (/[?#%*]/.test(name)) return;
    if (/^\.\.?(?:\/|$)/.test(name)) {
      if (name.includes("\\")) return;
      const base = path.resolve(directory, name);
      yield* namesFolder(name)
        ? this.inside(base, selection)
        : this.whole(base, selection);
      return;
    }
    const absolute = path.isAbsolute(name);
    if (
      !absolute &&
      (!bareSpecifier(name) ||
        /\\|\/(?:\.{0,2}\/|\.{1,2}$)/.test(name) ||
        importerDirectory(this.paths, name, directory) !== directory)
    )
      return;
    const [config, variant] = this.configs.scope(directory);
    if (!config || variant) return;
    if (!absolute && styleKinds.has(selection.kind))
      yield* this.whole(path.resolve(directory, name), selection);
    for (const base of usedPaths(config, name))
      yield* this.whole(base, selection);
    if (absolute) {
      yield* this.whole(cleanPath(name), selection);
      return;
    }
    if (config.baseUrl)
      yield* this.whole(path.resolve(config.baseUrl, name), selection);
    if (!this.pnp.file && namedPackage(name))
      yield* this.packages(name, directory, selection);
  }

  private *packages(
    name: string,
    directory: string,
    selection: Selection,
  ): Candidates {
    const identifier = packageName(name);
    const subpath = "." + name.slice(identifier.length);
    const own = nearestPackage(this.inputs, directory, false, false, true);
    const ownExports = usedExports(own?.manifest);
    if (
      own?.manifest.values("name")[0] === identifier &&
      ownExports !== undefined
    ) {
      yield* this.exported(own.directory, ownExports, subpath, selection);
      return;
    }
    for (const pkg of packageDirectories(this.paths, name, directory)) {
      const manifest = this.inputs.capturedPackage(
        path.join(pkg, "package.json"),
      );
      const exports = usedExports(manifest ?? undefined);
      if (exports !== undefined) {
        yield* this.exported(pkg, exports, subpath, selection);
        return;
      }
      yield* this.whole(path.resolve(pkg, subpath), selection);
    }
  }

  private *exported(
    pkg: string,
    exports: unknown,
    subpath: string,
    selection: Selection,
  ): Candidates {
    if (subpath.endsWith("/")) return;
    const target = selectedExport(
      pkg,
      exports,
      subpath,
      bundleSelection(
        resolutionOptions(this.paths.sourceRoot, this.paths.settings),
        selection.kind,
      ).conditions,
    );
    if (target) yield* this.target(target, selection);
  }

  private *whole(base: string | undefined, selection: Selection): Candidates {
    if (base === undefined) yield undefined;
    else yield* this.target({ base, exact: false }, selection);
  }

  private *target(target: FolderTarget, selection: Selection): Candidates {
    yield* besideCandidates({ ...target, ...selection }, this.orders);
    if (!target.exact) yield* this.inside(target.base, selection);
  }

  private *inside(base: string, { kind, first }: Selection): Candidates {
    const manifest = this.inputs.capturedPackage(
      path.join(base, "package.json"),
    );
    if (manifest === undefined) {
      if (!this.files.noFolder(base)) yield undefined;
      return;
    }
    yield* insideCandidates(
      { base, manifest: manifest ?? undefined, kind },
      this.paths.settings.mainFields,
      this.orders,
      first,
    );
  }
}
