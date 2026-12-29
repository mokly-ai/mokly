import fs from "node:fs";
import path from "node:path";

import type { Metafile } from "esbuild";

import type { Module } from "../generated/sidecar/Module.js";

import { ConfigInputs } from "./config-inputs.js";
import { missingFile } from "./file-digests.js";
import { usedPaths } from "./mapped-paths.js";
import { mappedFiles } from "./mapped-selection.js";
import { MetafileEdges } from "./metafile-edges.js";
import { modulePlaces } from "./missing-imports.js";
import type { PathLookup } from "./missing-imports.js";
import type { ModulePaths } from "./module-paths.js";
import { nearestPackage, packageDirectories } from "./package-lookup.js";
import { packageMapTargets, packageTarget } from "./package-map.js";
import { inside, sourceFile } from "./path-scope.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { PnpLocations } from "./pnp-locations.js";
import { resolutionRequest } from "./resolution-request.js";
import { namedPackage, packageName } from "./specifier.js";

/** The operating systems stop at a similar count. */
const LINK_LIMIT = 40;

/**
 * The paths through a symbolic link of the repository by which imports reach their modules.
 * A compiler gives only the real path of a module, so each import is compared with it. An
 * import that the real path follows directly reads no file.
 */
export class ImportLinks {
  private readonly written = new Set<string>();
  private readonly inputs = new PhysicalInputs();
  private readonly configs: ConfigInputs;
  private readonly pnp: PnpLocations;

  /** Without `tsconfig`, the compiler uses no `paths` and no `baseUrl` of a tsconfig file. */
  constructor(
    private readonly paths: ModulePaths,
    private readonly lookup: PathLookup = paths.settings,
    private readonly tsconfig = true,
  ) {
    this.configs = new ConfigInputs(this.inputs, paths, false);
    this.pnp = new PnpLocations(
      this.inputs,
      paths.configurationDirectory,
      paths,
    );
  }

  /** The sorted logical names of the paths. */
  get files(): string[] {
    return [...this.written].map((file) => this.paths.name(file)).sort();
  }

  /**
   * Record the way of an import, after its alias, from `directory` to the module `selected`.
   * The compiler takes the first place that has the module. A way without a link still gives
   * the module to a side that lacks the link, such as the next target of a `paths` pattern
   * or the installed package. So such an import records nothing.
   */
  add(name: string, directory: string, selected: string): void {
    try {
      let linked: string[] | undefined;
      for (const place of this.places(name, directory))
        for (const way of this.ways(place, selected)) {
          if (!way.length) return;
          linked ??= way;
        }
      if (linked && !this.installed(name, directory, selected))
        for (const file of linked) this.written.add(file);
    } catch {
      // A way that Mokly cannot read gives no path.
    }
  }

  private *places(name: string, directory: string): Generator<string> {
    if (/^\.\.?(?:\/|$)/.test(name)) yield path.resolve(directory, name);
    else if (path.isAbsolute(name)) yield name;
    else if (name.startsWith("#")) {
      const own = nearestPackage(this.inputs, directory, false, false, true);
      for (const value of own?.manifest.values("imports") ?? [])
        for (const { target } of packageMapTargets(
          value,
          name,
          undefined,
          0,
          true,
        ))
          if (target.startsWith("./"))
            yield packageTarget(own!.directory, target);
    } else if (this.tsconfig)
      for (const config of this.configs.settings(directory) ?? []) {
        yield* usedPaths(config, name);
        if (config.baseUrl) yield path.resolve(config.baseUrl, name);
      }
  }

  /** The paths of each way from a place to a module. A way without a link has no path. */
  private *ways(place: string, selected: string): Generator<string[]> {
    if (this.direct(place, selected)) {
      yield [];
      return;
    }
    const real = realFile(selected);
    for (const file of modulePlaces(place, this.lookup, (folder) =>
      this.manifest(folder),
    ))
      if (realFile(file) === real) yield this.links(file);
  }

  /** Whether the lookup of the place gives the module without a link, a manifest, or a read. */
  private direct(place: string, selected: string): boolean {
    const { resolveExtensions } = this.lookup;
    return (
      place === selected ||
      mappedFiles(place, resolveExtensions).includes(selected) ||
      (path.dirname(selected) === place &&
        mappedFiles(path.join(place, "index"), resolveExtensions).includes(
          selected,
        ))
    );
  }

  /** Whether an installed package with the name of the import holds the module. */
  private installed(name: string, directory: string, selected: string) {
    if (!namedPackage(name)) return false;
    const real = realFile(selected);
    const roots = [...this.pnp.roots(packageName(name), directory)];
    return [
      ...packageDirectories(this.paths, name, directory),
      ...roots.map((root) => root.directory),
    ].some((folder) => {
      const root = realFile(folder);
      return root !== undefined && real !== undefined && inside(root, real);
    });
  }

  /** The path and each path to which its links lead, until one has no link or is installed. */
  private links(file: string): string[] {
    const { sourceRoot } = this.paths;
    const passed: string[] = [];
    while (passed.length < LINK_LIMIT && sourceFile(sourceRoot, file)) {
      const next = linkedFile(sourceRoot, file);
      if (next === undefined) break;
      passed.push(file);
      file = next;
    }
    return passed;
  }

  private manifest(folder: string) {
    const file = path.join(folder, "package.json");
    return fs.existsSync(file)
      ? this.inputs.packageJson(file, false, false, true)
      : undefined;
  }
}

/** The path to which the first link of `file` below `root` leads, or none without a link. */
function linkedFile(root: string, file: string): string | undefined {
  const parts = path.relative(root, file).split(path.sep);
  let folder = root;
  for (const [index, part] of parts.entries()) {
    const entry = path.join(folder, part);
    if (fs.lstatSync(entry).isSymbolicLink()) {
      const target = path.resolve(folder, fs.readlinkSync(entry));
      // A link can write the source root in another form.
      const at = inside(root, target)
        ? target
        : path.join(
            fs.realpathSync.native(path.dirname(target)),
            path.basename(target),
          );
      return path.join(at, ...parts.slice(index + 1));
    }
    folder = entry;
  }
  return undefined;
}

function realFile(file: string): string | undefined {
  try {
    return fs.realpathSync.native(file);
  } catch (error) {
    if (missingFile(error)) return undefined;
    throw error;
  }
}

/** The paths of the imports of an esbuild bundle, also of the names that a template import reaches. */
export function bundleImportLinks(
  metafile: Metafile,
  paths: ModulePaths,
  graph: { modules: readonly Module[]; physical: ReadonlyMap<string, string> },
): { importLinks: string[] } {
  const links = new ImportLinks(paths);
  const edges = new MetafileEdges(metafile, paths.sourceRoot);
  const aliases = Object.entries(paths.settings.aliases).sort(
    ([a], [b]) => b.length - a.length,
  );
  for (const [importer, { imports }] of Object.entries(metafile.inputs)) {
    if (
      !path.isAbsolute(importer) ||
      edges.own(importer) ||
      !paths.repositoryOwned(importer)
    )
      continue;
    for (const edge of imports) {
      if (edge.external || edge.original === undefined) continue;
      const selection = edges.selection(edge.path);
      if (selection.kind !== "physical") continue;
      const request = resolutionRequest(
        edge.original,
        path.dirname(importer),
        aliases,
        paths.configurationDirectory,
      );
      if (request.kind === "lookup" && !path.isAbsolute(request.name))
        links.add(request.name, request.directory, selection.file);
    }
  }
  for (const { path: importer, linkedNames = [] } of graph.modules)
    for (const [name, file] of linkedNames) {
      const selected = graph.physical.get(file);
      if (selected !== undefined)
        links.add(name, path.dirname(graph.physical.get(importer)!), selected);
    }
  return { importLinks: links.files };
}
