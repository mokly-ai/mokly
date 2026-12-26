import path from "node:path";

import type { ImportKind } from "esbuild";

import type { ModuleResolution } from "../generated/sidecar/ModuleResolution.js";

import { CapturedFiles } from "./captured-files.js";
import {
  besideCandidates,
  extensionOrders,
  insideCandidates,
} from "./folder-candidate-order.js";
import type { ImportPlace } from "./import-places.js";
import type { PackageJson } from "./package-json.js";
import type { PhysicalInputs } from "./physical-inputs.js";
import type { PlanCandidates } from "./plan-candidates.js";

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
  ) {
    this.orders = extensionOrders(settings);
    this.files = new CapturedFiles(physical);
  }

  /** Record the places of one import that have no whole listing. */
  record(places: Iterable<ImportPlace>, kind: ImportKind): void {
    for (const place of places) if (this.place(place, kind)) return;
  }

  private place(place: ImportPlace, kind: ImportKind): boolean {
    const target = { base: place.base, exact: place.exact, kind };
    if (!place.folder && this.found(besideCandidates(target, this.orders)))
      return true;
    if (place.exact || this.absent(place.base)) return false;
    const inside = { ...target, manifest: this.manifest(place.base) };
    return this.found(
      insideCandidates(inside, this.settings.mainFields, this.orders, "module"),
    );
  }

  private absent(directory: string): boolean {
    return this.listed(directory)
      ? this.files.noFolder(directory)
      : !this.physical.observe(directory);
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

  /** A path in a listed folder is in the evidence, but a plan needs its name. */
  private listed(file: string): boolean {
    this.candidates.path(file);
    return this.physical.directories.has(path.dirname(file));
  }

  /** Whether esbuild takes this file. It uses the last entry of a name, in any letter case. */
  private present(file: string): boolean {
    if (this.listed(file)) return !!this.files.file(file);
    const present = this.physical.observe(file);
    const entry = this.physical.walkedEntries(file)?.entries.at(-1);
    if (!entry) return present && this.physical.exactFile(file);
    return (
      entry.kind === "file" || (entry.kind === "link" && entry.target !== null)
    );
  }
}
