import path from "node:path";

import type { ImportKind } from "esbuild";

import type { ModuleResolution } from "../generated/sidecar/ModuleResolution.js";

import { CapturedFiles } from "./captured-files.js";
import {
  besideCandidates,
  extensionOrders,
  insideCandidates,
} from "./folder-candidate-order.js";
import type { PhysicalInputs } from "./physical-inputs.js";

/** One place where esbuild looks for a file and then for a folder. */
interface Place {
  base: string;
  kind: ImportKind;
  /** An import that ends in a slash names only the folder. */
  folder: boolean;
}

/**
 * Record single paths where a whole listing would end the reuse after an
 * unrelated new file. The record stops at the first present file, because
 * esbuild takes that file.
 */
export class OrderedInputs {
  private readonly orders;
  private readonly files: CapturedFiles;

  constructor(
    private readonly physical: PhysicalInputs,
    private readonly settings: ModuleResolution,
  ) {
    this.orders = extensionOrders(settings);
    this.files = new CapturedFiles(physical);
  }

  /** Record the entry files of a folder that has a manifest. Its folder and its parent have a listing. */
  entries(place: Place): void {
    const manifest = path.join(place.base, "package.json");
    if (this.physical.capturedPackage(manifest)) this.place(place);
  }

  /** Record each path of a place that has no listing. */
  place({ base, kind, folder }: Place): void {
    const target = { base, exact: false, kind };
    if (!folder && this.found(besideCandidates(target, this.orders))) return;
    if (this.absent(base)) return;
    const file = path.join(base, "package.json");
    this.physical.file(file);
    const manifest = this.physical.capturedPackage(file) ?? undefined;
    this.found(
      insideCandidates(
        { base, manifest, kind },
        this.settings.mainFields,
        this.orders,
        "module",
      ),
    );
  }

  private absent(directory: string): boolean {
    this.physical.exactFile(directory);
    return this.physical.walkedKind(directory) === "absent";
  }

  private found(files: Iterable<string>): boolean {
    for (const file of files) {
      const listed = this.physical.directories.has(path.dirname(file))
        ? this.files.file(file)
        : undefined;
      if (listed === undefined ? this.physical.exactFile(file) : listed)
        return true;
    }
    return false;
  }
}
