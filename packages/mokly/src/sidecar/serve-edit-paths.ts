import fs from "node:fs";
import path from "node:path";

import type { PathSettings } from "./config-inputs.js";
import { mappedCandidates } from "./mapped-paths.js";
import { mappedSelection } from "./mapped-selection.js";
import type { SelectedImport } from "./metafile-edges.js";
import type { ModulePaths } from "./module-paths.js";
import { EVIDENCE_LIMIT } from "./physical-input-reader.js";
import type { LookupRequest } from "./resolution-request.js";
import type { ServeEditConfigs } from "./serve-edit-configs.js";

/** Add readable mapped lookups to the existing live directory and metadata checks. */
export class ServeEditPaths {
  private readonly directories = new Set<string>();
  private readonly files = new Set<string>();
  private stagedBytes = 0;

  constructor(
    private readonly paths: ModulePaths,
    private readonly configs: ServeEditConfigs,
  ) {}

  private stage(set: Set<string>, file: string): boolean {
    if (set.has(file)) return true;
    if (!this.directories.has(file) && !this.files.has(file)) {
      const bytes = 2 * Buffer.byteLength(JSON.stringify(file)) + 128;
      if (bytes > EVIDENCE_LIMIT - this.stagedBytes) return false;
      this.stagedBytes += bytes;
    }
    set.add(file);
    return true;
  }

  accept(request: LookupRequest, selection: SelectedImport): boolean {
    try {
      // A chain that Mokly cannot read adds no lookups and keeps the marker.
      const configs = this.configs.scope(request.directory) ?? [];
      return configs.every((config) =>
        this.mapped(config, request.name, selection),
      );
    } catch {
      return false;
    }
  }

  private mapped(
    config: PathSettings,
    name: string,
    selection: SelectedImport,
  ): boolean {
    let configured = false;
    let contained = false;
    for (const base of mappedCandidates(config, name)) {
      configured = true;
      if (selection.kind === "unknown") return false;
      const kind = mappedSelection(
        base,
        selection.file,
        this.paths.settings.resolveExtensions,
      );
      if (kind === "file") return true;
      if (!this.stage(this.directories, path.dirname(base))) return false;
      if (kind === "directory") return true;
      if (kind === "contained") contained = true;
      if (
        !this.stage(this.directories, base) ||
        !this.stage(this.files, path.join(base, "package.json"))
      )
        return false;
    }
    return (
      !configured ||
      contained ||
      (selection.kind === "physical" &&
        (selection.file.split(path.sep).includes("node_modules") ||
          this.paths.dependencyDirectory(selection.file) !== undefined))
    );
  }

  finish(): boolean {
    try {
      for (const directory of this.directories) this.paths.name(directory);
      for (const file of this.files) {
        this.paths.name(file);
        const stat = fs.statSync(file, { throwIfNoEntry: false });
        if (!stat || stat.isFile()) continue;
        // The live checks follow each link, so they do not see its new target.
        if (!stat.isDirectory() || fs.realpathSync.native(file) !== file)
          return false;
        this.configs.folder(file);
      }
    } catch {
      return false;
    }
    for (const directory of this.directories)
      this.paths.lookups.directory(directory);
    for (const file of this.files) this.paths.lookups.file(file);
    return true;
  }
}
