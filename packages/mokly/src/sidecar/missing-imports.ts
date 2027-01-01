import fs from "node:fs";
import path from "node:path";

import type { PluginBuild, ResolveOptions } from "esbuild";

import { ConfigInputs } from "./config-inputs.js";
import { pathState } from "./file-states.js";
import type { FolderTarget } from "./folder-candidates.js";
import { resolveImport } from "./importer-resolution.js";
import { mappedCandidates } from "./mapped-paths.js";
import { mappedFiles, resolutionExtensions } from "./mapped-selection.js";
import type { ModulePaths } from "./module-paths.js";
import type { PackageJson } from "./package-json.js";
import { nearestPackage, packageDirectories } from "./package-lookup.js";
import {
  packageMainTargets,
  packageMapTargets,
  packageTarget,
} from "./package-map.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { resolutionRequest } from "./resolution-request.js";
import { namedPackage, packageName } from "./specifier.js";

/**
 * The imports that one request records. A bundle succeeds only after every failed import has a
 * target, so a repair of the first ones starts the attempt that records the others.
 */
const IMPORT_LIMIT = 100;

/** What a lookup of a path tries beside the path itself. */
export interface PathLookup {
  readonly mainFields: readonly string[];
  readonly resolveExtensions: readonly string[];
  /** The start of another name that the lookup tries, such as `_` in Sass. */
  readonly prefix?: string;
}

/** The place in a package copy where a lookup starts. */
export interface LookupTarget extends FolderTarget {
  /** Whether the target is the folder of the package itself. */
  readonly root: boolean;
  /** Whether the import ends in a slash. */
  readonly folder: boolean;
}

/** Each path that a compiler tries for a target, in its order. `manifest` reads the one in it. */
export type LookupOrder = (
  target: LookupTarget,
  manifest: () => PackageJson | undefined,
) => Iterable<string>;

const requests = new WeakMap<ModulePaths, MissingImports>();

/** The imports of one request that gave no file. A good result never reports them. */
export function missingImports(paths: ModulePaths): MissingImports {
  let missing = requests.get(paths);
  if (!missing) requests.set(paths, (missing = new MissingImports(paths)));
  return missing;
}

/** Resolve an import, and record the places of an import that gives no file. */
export async function resolveRecorded(
  paths: ModulePaths,
  build: PluginBuild,
  name: string,
  options: ResolveOptions,
): ReturnType<typeof resolveImport> {
  const resolved = await resolveImport(paths, build, name, options);
  if (resolved.errors.length)
    missingImports(paths).record(name, options.resolveDir ?? "");
  return resolved;
}

/**
 * Record each file that can give a failed import a target. The record holds more
 * places than the lookup, such as the targets of inactive conditions, because an
 * extra place costs only another attempt.
 */
export class MissingImports {
  /** The state of each place just after the lookup, or `null` for no file. */
  readonly files = new Map<string, string | null>();
  private readonly recorded = new Set<string>();
  private readonly inputs = new PhysicalInputs();
  private readonly configs: ConfigInputs;

  constructor(private readonly paths: ModulePaths) {
    this.configs = new ConfigInputs(this.inputs, paths, false);
  }

  record(name: string, directory: string): void {
    if (!this.accepts([name, directory])) return;
    const { aliases } = this.paths.settings;
    const request = resolutionRequest(
      name,
      directory,
      Object.entries(aliases).sort(([a], [b]) => b.length - a.length),
      this.paths.configurationDirectory,
    );
    if (request.kind !== "lookup" || !path.isAbsolute(request.directory))
      return;
    this.keep(this.places(request.name, request.directory));
  }

  /** Record each file that can give the absolute path `base` a target. */
  recordPath(base: string, lookup: PathLookup): void {
    if (!this.accepts([base, lookup])) return;
    for (const written of spellings(base, lookup))
      this.keep(this.module(written, lookup));
  }

  /** Each file that a lookup of the absolute path `base` tries, without a record. */
  pathPlaces(base: string, lookup: PathLookup): string[] {
    return spellings(base, lookup).flatMap((written) => [
      ...this.module(written, lookup),
    ]);
  }

  /**
   * Each file of the package copy at `pkg` that can supply the import `name`,
   * without a record. An `exports` field allows only its own targets. A `null`
   * value counts as no field.
   */
  copyPlaces(pkg: string, name: string, lookup: PathLookup): string[] {
    const subpath = "." + name.slice(packageName(name).length);
    const exported = this.exported(pkg);
    if (!exported.length)
      return this.pathPlaces(path.join(pkg, subpath), lookup);
    return exported.flatMap((value) =>
      [...packageMapTargets(value, subpath, undefined, 0, true)]
        .filter(({ target }) => target.startsWith("./"))
        .map(({ target }) => packageTarget(pkg, target)),
    );
  }

  /**
   * The files that a lookup with `order` tries for the import `name` in the
   * package copy at `pkg`. Each target that `exports` can give has its own list,
   * because the conditions of the lookup decide between them.
   */
  *copyOrders(
    pkg: string,
    name: string,
    order: LookupOrder,
  ): Generator<Iterable<string>> {
    const written = name.replace(/[?#].*$/, "");
    const subpath = "." + written.slice(packageName(written).length);
    const exported = this.exported(pkg);
    if (!exported.length) {
      const base = path.resolve(pkg, subpath);
      const folder = subpath.endsWith("/");
      const target = { base, exact: false, root: base === pkg, folder };
      yield order(target, () => this.manifest(base));
    }
    for (const value of exported)
      for (const { target, folder } of packageMapTargets(
        value,
        subpath,
        undefined,
        0,
        true,
      )) {
        if (!target.startsWith("./")) continue;
        const base = packageTarget(pkg, target);
        const place = { base, exact: !folder, root: false, folder: false };
        yield order(place, () => this.manifest(base));
      }
  }

  /**
   * The folder of the package around `directory`, when its `exports` supply an
   * import of `name` from there. A package can import itself only through them.
   */
  ownPackage(name: string, directory: string): string | undefined {
    const own = nearestPackage(this.inputs, directory, false, false, true);
    if (own?.manifest.first("name") !== name) return;
    return this.exported(own.directory).length ? own.directory : undefined;
  }

  /** The values of `exports`. A `null` value counts as no field. */
  private exported(pkg: string): unknown[] {
    const values = this.manifest(pkg)?.values("exports") ?? [];
    return values.filter((value) => value !== null);
  }

  /** Whether the record has a place for an import that it does not hold yet. */
  private accepts(request: unknown[]): boolean {
    const key = JSON.stringify(request);
    if (this.recorded.has(key) || this.recorded.size >= IMPORT_LIMIT)
      return false;
    this.recorded.add(key);
    return true;
  }

  private keep(places: Generator<string>): void {
    try {
      for (const file of places)
        if (!this.files.has(file)) this.files.set(file, pathState(file));
    } catch {
      // The failed import keeps its own error, with the places found so far.
    }
  }

  private *places(name: string, directory: string): Generator<string> {
    if (/^\.\.?(?:\/|$)/.test(name)) {
      yield* this.module(path.resolve(directory, name));
      return;
    }
    if (name.startsWith("#")) {
      const own = nearestPackage(this.inputs, directory, false, false, true);
      if (!own) return;
      yield path.join(own.directory, "package.json");
      yield* this.targets(own.directory, own.manifest, "imports", name);
      return;
    }
    for (const config of this.configs.scope(directory))
      for (const base of mappedCandidates(config, name))
        yield* this.module(base);
    for (const [file, { kind }] of this.inputs.inputs)
      if (kind === "file" || kind === "absent") yield file;
    if (path.isAbsolute(name)) yield* this.module(name);
    else if (namedPackage(name)) yield* this.packages(name, directory);
  }

  private *packages(name: string, directory: string): Generator<string> {
    const identifier = packageName(name);
    const subpath = "." + name.slice(identifier.length);
    const own = nearestPackage(this.inputs, directory, false, false, true);
    if (own?.manifest.values("name")[0] === identifier) {
      yield path.join(own.directory, "package.json");
      yield* this.targets(own.directory, own.manifest, "exports", subpath);
    }
    for (const pkg of packageDirectories(this.paths, name, directory)) {
      const manifest = this.manifest(pkg);
      yield path.join(pkg, "package.json");
      if (manifest) yield* this.targets(pkg, manifest, "exports", subpath);
      yield* this.module(path.join(pkg, subpath));
    }
  }

  private *targets(
    pkg: string,
    manifest: PackageJson,
    field: "exports" | "imports",
    requested: string,
  ): Generator<string> {
    for (const value of manifest.values(field))
      for (const { target } of packageMapTargets(
        value,
        requested,
        undefined,
        0,
        true,
      ))
        if (target.startsWith("./"))
          yield* this.module(packageTarget(pkg, target));
        else if (field === "imports" && namedPackage(target))
          yield* this.packages(target, pkg);
  }

  /** The files of a path and of its folder. esbuild also ignores a suffix that starts with `?` or `#`. */
  private *module(
    written: string,
    { mainFields, resolveExtensions, prefix = "" }: PathLookup = this.paths
      .settings,
  ): Generator<string> {
    const suffix = written.search(/[?#]/);
    for (const base of suffix < 0
      ? [written]
      : [written, written.slice(0, suffix)]) {
      yield* mappedFiles(base, resolveExtensions);
      yield path.join(base, "package.json");
      const manifest = this.manifest(base);
      const mains = manifest
        ? [...packageMainTargets(base, manifest, mainFields)]
        : [];
      for (const main of mains) yield* mappedFiles(main, resolveExtensions);
      for (const folder of [base, ...mains])
        for (const extension of resolutionExtensions(resolveExtensions))
          for (const start of new Set(["", prefix]))
            yield path.join(folder, start + "index" + extension);
    }
  }

  private manifest(directory: string): PackageJson | undefined {
    if (!fs.existsSync(path.join(directory, "package.json"))) return undefined;
    return this.inputs.packageJson(
      path.join(directory, "package.json"),
      false,
      false,
      true,
    );
  }
}

/** A path, and the path with the prefix that a Sass import can omit. */
function spellings(base: string, { prefix }: PathLookup): string[] {
  return prefix
    ? [base, path.join(path.dirname(base), prefix + path.basename(base))]
    : [base];
}
