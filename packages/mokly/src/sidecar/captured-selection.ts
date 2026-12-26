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
import { ImportPlaces } from "./import-places.js";
import type { ModulePaths } from "./module-paths.js";
import { importerDirectory } from "./package-directory.js";
import type { PhysicalInputs } from "./physical-inputs.js";
import type { PnpLocations } from "./pnp-locations.js";
import type { LookupRequest } from "./resolution-request.js";
import { bareSpecifier } from "./specifier.js";

/** The edge of the metafile, with the specifier as written when esbuild dropped its suffix. */
interface Edge {
  kind: ImportKind;
  original?: string;
  written?: string;
}

/** The next path of a lookup, or `undefined` where the capture gives no order. */
type Candidates = Generator<string | undefined, void>;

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
  private readonly places: ImportPlaces;
  private readonly files: CapturedFiles;
  /** Each compared lookup. Many modules of one folder import the same path. */
  private readonly compared = new Set<string>();

  constructor(
    private readonly inputs: PhysicalInputs,
    private readonly paths: ModulePaths,
    private readonly configs: ConfigInputs,
    pnp: PnpLocations,
  ) {
    this.places = new ImportPlaces(inputs, paths, pnp);
    this.orders = extensionOrders(paths.settings);
    this.files = new CapturedFiles(inputs);
  }

  /** Whether a captured file precedes the selected module in the same lookup. */
  contradicts(
    request: LookupRequest,
    { kind, original = "", written = original }: Edge,
    selected: string,
  ): boolean {
    const { name, directory } = request;
    const suffix = written.slice(original.length);
    const lookup = [name, directory, kind, selected, suffix].join("\0");
    if (this.compared.has(lookup)) return false;
    this.compared.add(lookup);
    if (suffix && this.possible({ name: name + suffix, directory }, kind))
      return true;
    return (
      this.preceded(request, { kind, first: "module" }, selected) &&
      this.preceded(request, { kind, first: "index" }, selected)
    );
  }

  /** Whether esbuild can find the whole name, which it tries before it drops a suffix. */
  private possible(request: Omit<LookupRequest, "kind">, kind: ImportKind) {
    const lookup = { ...request, kind: "lookup" } as const;
    for (const file of this.ordered(lookup, { kind, first: "module" })) {
      const found = file === undefined ? undefined : this.files.file(file);
      if (found !== null) return true;
    }
    return false;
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
    request: LookupRequest,
    selection: Selection,
  ): Candidates {
    if (!/[?#]/.test(request.name)) yield* this.ordered(request, selection);
  }

  private *ordered(request: LookupRequest, selection: Selection): Candidates {
    const { name, directory } = request;
    if (/[%*]/.test(name)) return yield undefined;
    const relative = /^\.\.?(?:\/|$)/.test(name);
    if (relative && name.includes("\\")) return yield undefined;
    if (
      !relative &&
      !path.isAbsolute(name) &&
      (!bareSpecifier(name) ||
        /\\|\/(?:\.{0,2}\/|\.{1,2}$)/.test(name) ||
        importerDirectory(this.paths, name, directory) !== directory)
    )
      return yield undefined;
    const [config, variant] = relative ? [] : this.configs.scope(directory);
    if (!relative && (!config || variant)) return yield undefined;
    for (const place of this.places.of(request, selection.kind, config)) {
      if (!place.clean) {
        yield undefined;
        continue;
      }
      if (place.beside !== undefined)
        yield* besideCandidates({ ...place, ...selection }, this.orders);
      if (!place.exact) yield* this.inside(place.base, selection);
    }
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
