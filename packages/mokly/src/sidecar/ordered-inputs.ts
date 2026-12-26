import path from "node:path";

import type { ImportKind } from "esbuild";

import type { ModuleResolution } from "../generated/sidecar/ModuleResolution.js";
import type { PhysicalEntry } from "../generated/sidecar/PhysicalEntry.js";

import { CapturedFiles } from "./captured-files.js";
import type { PathSettings } from "./config-inputs.js";
import {
  besideCandidates,
  extensionOrders,
  insideCandidates,
} from "./folder-candidate-order.js";
import type { ImportPlace, ImportPlaces } from "./import-places.js";
import type { PackageJson } from "./package-json.js";
import type { PhysicalInputs } from "./physical-inputs.js";
import type { PlanCandidates } from "./plan-candidates.js";
import type { LookupRequest } from "./resolution-request.js";

/**
 * Record single paths where a whole listing would end the reuse after an
 * unrelated new file. The record stops at the file that esbuild takes.
 */
export class OrderedInputs {
  private readonly orders;
  private readonly files: CapturedFiles;

  constructor(
    private readonly physical: PhysicalInputs,
    private readonly candidates: PlanCandidates,
    private readonly settings: ModuleResolution,
    private readonly places: ImportPlaces,
  ) {
    this.orders = extensionOrders(settings);
    this.files = new CapturedFiles(physical);
  }

  /**
   * Record the places of one import that have no whole listing. `entries` says
   * whether a named folder outside Yarn PnP has entry files.
   */
  record(
    request: LookupRequest,
    kind: ImportKind,
    config: PathSettings | undefined,
    entries: boolean,
  ): void {
    if (this.follow(this.places.of(request, kind, config), kind)) return;
    const manifest = (directory: string) => this.manifest(directory);
    for (const places of this.places.pnpPackages(
      request,
      kind,
      entries,
      manifest,
    ))
      this.follow(places, kind);
  }

  /** Whether one of the places has the file that esbuild takes. */
  private follow(places: Iterable<ImportPlace>, kind: ImportKind): boolean {
    for (const place of places) if (this.place(place, kind)) return true;
    return false;
  }

  private place(place: ImportPlace, kind: ImportKind): boolean {
    const { base, beside, exact } = place;
    if (
      beside !== undefined &&
      this.found(besideCandidates({ base: beside, exact, kind }, this.orders))
    )
      return true;
    const opened = !exact && this.opened(place.left);
    if (opened === false) return false;
    const inside = { base, kind, manifest: this.manifest(base) };
    const { mainFields } = this.settings;
    const found = (first: "module" | "index") =>
      this.found(insideCandidates(inside, mainFields, this.orders, first));
    // An import can get either result of a `module` folder.
    return found("module") && found("index") && opened === true;
  }

  /** Whether esbuild can open a written folder, or `undefined` when a link hides which one. */
  private opened(left: readonly string[]): boolean | undefined {
    let opened: boolean | undefined = true;
    for (const directory of left) {
      if (!this.physical.observe(directory, "absent")) return false;
      const kind = this.physical.walkedKind(directory);
      if (kind === "link") opened = undefined;
      else if (kind !== "directory") return false;
    }
    return opened;
  }

  private manifest(directory: string): PackageJson | undefined {
    const file = path.join(directory, "package.json");
    if (!this.present(file)) return undefined;
    this.physical.file(file);
    return this.physical.capturedPackage(file) ?? undefined;
  }

  private found(files: Iterable<string>): boolean {
    for (const file of files) if (this.present(file)) return true;
    return false;
  }

  /** Whether esbuild takes this file. It uses the last entry of a name, in any letter case. */
  private present(file: string): boolean {
    // A path in a listed folder is in the evidence, but a plan needs its name.
    this.candidates.path(file);
    if (this.physical.directories.has(path.dirname(file))) {
      const listed = this.files.file(file);
      if (listed !== undefined) return !!listed;
      return selectable(this.physical.sharedEntries(file)?.entries.at(-1));
    }
    const present = this.physical.observe(file, "noFile");
    const entry = this.physical.walkedEntries(file)?.entries.at(-1);
    return entry ? selectable(entry) : present && this.physical.exactFile(file);
  }
}

function selectable(entry: PhysicalEntry | undefined): boolean {
  return (
    entry?.kind === "file" || (entry?.kind === "link" && entry.target !== null)
  );
}
