import fs from "node:fs";
import path from "node:path";

import type { ImportKind } from "esbuild";

import type { ReuseEvidence } from "../generated/sidecar/ReuseEvidence.js";

import type { PathSettings } from "./config-inputs.js";
import { missingFile } from "./file-digests.js";
import { folderRowBytes } from "./folder-candidates.js";
import type { FolderOrder } from "./folder-order.js";
import { markedFileEvidence } from "./marked-file-evidence.js";
import type { SelectedImport } from "./metafile-edges.js";
import type { ModulePaths } from "./module-paths.js";
import type { FolderSelection } from "./package-folder-maps.js";
import { PackageFolders } from "./package-folders.js";
import { packageFolderFiles } from "./package-map.js";
import { EVIDENCE_LIMIT } from "./physical-input-reader.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { pnpFiles } from "./pnp-files.js";
import { PnpLocations } from "./pnp-locations.js";
import type { LookupRequest } from "./resolution-request.js";

/** Follow a dangling link to its absent final target. */
function danglingTarget(file: string): string | undefined {
  if (!brokenLink(file)) return undefined;
  const seen = new Set([file]);
  let target = file;
  do {
    target = path.resolve(
      fs.realpathSync.native(path.dirname(target)),
      fs.readlinkSync(target),
    );
    if (seen.has(target)) throw new Error("candidate link cycle");
    seen.add(target);
  } while (link(target));
  return target;
}

function link(file: string): boolean {
  try {
    return (
      fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() ?? false
    );
  } catch (error) {
    if (!missingFile(error)) throw error;
    return false;
  }
}

function brokenLink(file: string): boolean {
  if (!link(file)) return false;
  try {
    return fs.statSync(file, { throwIfNoEntry: false }) === undefined;
  } catch (error) {
    if (!missingFile(error)) throw error;
    return true;
  }
}

/** Stage the shared candidates only for imports selected through a package folder map. */
export class PackageFolderLookups {
  private readonly inputs = new PhysicalInputs();

  private readonly folders: PackageFolders;
  private readonly directories = new Set<string>();
  private readonly files = new Set<string>();
  private readonly links = new Map<string, string>();
  private bytes = 0;
  private folder = false;

  constructor(
    private readonly paths: ModulePaths,
    private readonly configuration: string,
    cachedScope: (directory: string) => PathSettings | undefined,
    private readonly order: FolderOrder,
  ) {
    this.folders = new PackageFolders(
      this.inputs,
      paths,
      new PnpLocations(this.inputs, configuration, paths),
      undefined,
      true,
      false,
      cachedScope,
    );
  }

  private reserve(file: string): void {
    this.bytes += folderRowBytes(file);
    if (this.bytes > EVIDENCE_LIMIT)
      throw new Error("package folder lookup limit");
  }

  private stage(set: Set<string>, file: string): void {
    if (set.has(file)) return;
    if (!this.directories.has(file) && !this.files.has(file)) {
      this.reserve(file);
    }
    if (set === this.directories) this.paths.name(file);
    set.add(file);
  }

  accept(
    request: LookupRequest,
    selection: SelectedImport,
    kind: ImportKind,
  ): boolean {
    try {
      const found = this.folders.lookup(
        request.name,
        request.directory,
        selection.kind === "physical" ? selection.file : undefined,
      );
      if (found && (!found.placed || found.candidates?.overflow)) return false;
      if (!found?.candidates?.present) return true;
      this.folder = true;
      for (const base of found.candidates.values) {
        this.stage(this.directories, path.dirname(base));
        this.stage(this.directories, base);
        this.stage(this.files, path.join(base, "package.json"));
        for (const file of packageFolderFiles(
          base,
          this.paths.settings.resolveExtensions,
        )) {
          const target = danglingTarget(file);
          if (target !== undefined) this.stage(this.files, target);
        }
      }
      if (!this.place(found, request.name, kind, selection)) return false;
      for (const manifest of found.manifests) this.stage(this.files, manifest);
      return true;
    } catch {
      return false;
    }
  }

  /** Each target that reaches the module joins the order check of the listings. */
  private place(
    found: FolderSelection,
    name: string,
    kind: ImportKind,
    selection: SelectedImport,
  ): boolean {
    if (selection.kind !== "physical") return false;
    const selected = selection.file;
    let reached = found.exact ?? false;
    for (const base of found.candidates?.targets() ?? []) {
      const earlier = this.order.place(
        base,
        this.inputs.packageJson(
          path.join(base, "package.json"),
          true,
          false,
          true,
        ),
        { name, kind, selected },
        (file) => this.inputs.canonicalFile(file, false),
      );
      if (!this.inputs.complete) return false;
      if (!earlier) continue;
      reached = true;
      for (const file of earlier) this.pin(file);
    }
    return reached;
  }

  /** Pin an earlier candidate link that esbuild skips, because it reaches no file. */
  private pin(file: string): void {
    if (this.links.has(file) || !link(file)) return;
    const absent = danglingTarget(file);
    if (absent !== undefined) this.stage(this.files, absent);
    const target = absent ?? this.inputs.canonicalDirectory(file, false);
    if (target === undefined) return;
    this.reserve(file);
    this.links.set(file, target);
    this.order.skip(file);
  }

  finish(): ReuseEvidence | undefined {
    try {
      if (this.folder || this.folders.registry)
        for (const { file } of pnpFiles(this.configuration)) {
          this.inputs.file(file);
          this.stage(this.files, file);
        }
      if (!this.inputs.complete) return undefined;
    } catch {
      return undefined;
    }
    const evidence = markedFileEvidence(this.inputs, this.files, this.links);
    if (!evidence) return undefined;
    for (const directory of this.directories)
      this.paths.lookupDirectories.add(directory);
    return evidence;
  }
}
