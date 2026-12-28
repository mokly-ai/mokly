import fs from "node:fs";
import path from "node:path";

import type { ImportKind } from "esbuild";

import { ConfigInputs } from "./config-inputs.js";
import { missingFile } from "./file-digests.js";
import {
  besideCandidates,
  extensionOrders,
  foldedName,
  insideCandidates,
} from "./folder-candidate-order.js";
import { ImportPlaces } from "./import-places.js";
import type { ImportPlace } from "./import-places.js";
import type { ModulePaths } from "./module-paths.js";
import type { PackageJson } from "./package-json.js";
import { nearestPackage } from "./package-lookup.js";
import { packageMapTargets, packageTarget } from "./package-map.js";
import type { PackageScope } from "./package-scope.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { resolutionRequest } from "./resolution-request.js";
import type { LookupRequest } from "./resolution-request.js";

/** The files that decide whether a folder has a fallback, and the real paths of its index files. */
interface FolderFallback {
  read: readonly string[];
  indexes: ReadonlySet<string>;
}

/**
 * Whether esbuild can have moved a native import to the index file of its
 * folder. It looks at each folder that the import can reach. A lookup that it
 * cannot follow counts as possible, and costs only one more compile.
 */
export class ModuleFallback {
  private readonly inputs = new PhysicalInputs();
  private readonly configs: ConfigInputs;
  private readonly places: ImportPlaces;
  private readonly aliases;
  private readonly orders;
  private readonly directories = new Map<string, string | undefined>();
  private readonly folders = new Map<string, FolderFallback>();

  constructor(
    private readonly paths: ModulePaths,
    private readonly scope: PackageScope,
  ) {
    this.configs = new ConfigInputs(this.inputs, paths, false);
    this.places = new ImportPlaces(this.inputs, paths, {}, (file) =>
      this.manifest(file),
    );
    this.aliases = Object.entries(paths.settings.aliases).sort(
      ([a], [b]) => b.length - a.length,
    );
    this.orders = extensionOrders(paths.settings);
  }

  /** `read` gets each file whose state the answer depends on. */
  async possible(
    name: string,
    directory: string,
    kind: ImportKind,
    file: string,
    read?: (file: string) => void,
  ): Promise<boolean> {
    if (this.paths.settings.mainFields.length || kind === "require-call")
      return false;
    if (await this.scope.moduleFallback(file)) return true;
    const request = resolutionRequest(
      name,
      directory,
      this.aliases,
      this.paths.configurationDirectory,
    );
    if (request.kind !== "lookup") return false;
    try {
      for (const place of this.reached(request, kind))
        if (this.moved(place, kind, file, read)) return true;
    } catch {
      return true;
    }
    return !this.inputs.complete || !this.configs.readable;
  }

  private *reached(
    request: LookupRequest,
    kind: ImportKind,
  ): Generator<ImportPlace> {
    const { name, directory } = request;
    if (name.startsWith("#")) {
      yield* this.imported(request, kind);
      return;
    }
    const plain =
      /^\.\.?(?:\/|$)/.test(name) ||
      directory.split(path.sep).includes("node_modules");
    for (const config of plain ? [undefined] : this.configs.scope(directory))
      yield* this.places.of(request, kind, config);
  }

  /** Each target that the `imports` of a package gives a name, under any condition. */
  private *imported(
    { name, directory }: LookupRequest,
    kind: ImportKind,
  ): Generator<ImportPlace> {
    const own = nearestPackage(this.inputs, directory, false, false, true);
    if (!own) return;
    for (const value of own.manifest.values("imports"))
      for (const { target, folder } of packageMapTargets(value, name)) {
        if (target.startsWith("#")) continue;
        if (!target.startsWith("./"))
          yield* this.reached(
            { kind: "lookup", name: target, directory: own.directory },
            kind,
          );
        else if (folder) {
          const base = packageTarget(own.directory, target);
          yield { base, beside: base, exact: false, clean: true, left: [] };
        }
      }
  }

  private moved(
    { base, beside, exact }: ImportPlace,
    kind: ImportKind,
    file: string,
    read?: (file: string) => void,
  ): boolean {
    if (exact) return false;
    const parent = this.directory(path.dirname(base));
    if (parent === undefined) return false;
    if (beside === base) {
      // esbuild takes a file beside a folder before it opens the folder.
      const real = path.join(parent, path.basename(base));
      const files = besideCandidates({ base: real, exact, kind }, this.orders);
      for (const candidate of files) if (candidate === file) return false;
    }
    const key = JSON.stringify([base, kind]);
    let folder = this.folders.get(key);
    if (!folder) this.folders.set(key, (folder = this.folder(base, kind)));
    if (read) folder.read.forEach(read);
    return folder.indexes.has(file);
  }

  /** The real path of a folder, or nothing when it is absent. */
  private directory(directory: string): string | undefined {
    if (!this.directories.has(directory))
      this.directories.set(directory, realPath(directory));
    return this.directories.get(directory);
  }

  private folder(base: string, kind: ImportKind): FolderFallback {
    const file = path.join(base, "package.json");
    const manifest = this.manifest(file);
    const read = [file];
    const indexes = new Set<string>();
    // esbuild reads an entry field only when it is a non-empty string.
    const field = (name: string) => {
      const value = manifest?.first(name);
      return typeof value === "string" && value !== "";
    };
    if (field("module") && !field("main")) {
      const target = { base, manifest: undefined, kind };
      const names = new Set<string>();
      for (const index of insideCandidates(target, [], this.orders, "index"))
        names.add(foldedName(path.basename(index)));
      for (const name of fs.readdirSync(base)) {
        if (!names.has(foldedName(name))) continue;
        const index = path.join(base, name);
        read.push(index);
        const real = realPath(index);
        if (real !== undefined) indexes.add(real);
      }
    }
    return { read, indexes };
  }

  private manifest(file: string): PackageJson | undefined {
    return this.inputs.packageJson(file, false, false, true);
  }
}

function realPath(file: string): string | undefined {
  try {
    return fs.realpathSync.native(file);
  } catch (error) {
    if (!missingFile(error)) throw error;
  }
}
