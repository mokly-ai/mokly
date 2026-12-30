import path from "node:path";

import type { ImportKind } from "esbuild";

import type { Module } from "../generated/sidecar/Module.js";

import { ConfigInputs } from "./config-inputs.js";
import {
  besideCandidates,
  extensionOrders,
  insideCandidates,
} from "./folder-candidate-order.js";
import { ImportPlaces, besideStyle } from "./import-places.js";
import type { ImportPlace } from "./import-places.js";
import { LinkRoutes } from "./link-routes.js";
import { usedPaths } from "./mapped-paths.js";
import { MetafileEdges } from "./metafile-edges.js";
import type { FileMetafile } from "./module-files.js";
import type { ModulePaths } from "./module-paths.js";
import { bundleSelection, selectedImport } from "./package-export-target.js";
import type { PackageJson } from "./package-json.js";
import { nearestPackage } from "./package-lookup.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { PnpLocations } from "./pnp-locations.js";
import { PnpPlaces } from "./pnp-places.js";
import { resolutionRequest } from "./resolution-request.js";
import type { LookupRequest } from "./resolution-request.js";
import { resolutionOptions } from "./resolution.js";
import { namedPackage, suffixStart } from "./specifier.js";

/** Each file that esbuild tries for an import, in its order. */
class BundleCandidates {
  private readonly inputs = new PhysicalInputs();
  private readonly configs: ConfigInputs;
  private readonly places: ImportPlaces;
  private readonly pnp: PnpLocations;
  private readonly pnpPlaces: PnpPlaces;
  private readonly aliases: Array<[string, string]>;
  private readonly orders;

  constructor(private readonly paths: ModulePaths) {
    const { inputs } = this;
    this.configs = new ConfigInputs(inputs, paths, false);
    this.pnp = new PnpLocations(inputs, paths.configurationDirectory, paths);
    this.places = new ImportPlaces(inputs, paths, this.pnp, (file) =>
      this.read(file),
    );
    this.pnpPlaces = new PnpPlaces(inputs, this.pnp, this.places);
    this.aliases = Object.entries(paths.settings.aliases).sort(
      ([a], [b]) => b.length - a.length,
    );
    this.orders = extensionOrders(paths.settings);
  }

  *of(name: string, directory: string, kind: ImportKind): Generator<string> {
    const request = resolutionRequest(
      name,
      directory,
      this.aliases,
      this.paths.configurationDirectory,
    );
    // The other side can still read an absolute path.
    if (request.kind !== "lookup" || path.isAbsolute(request.name)) return;
    const end = suffixStart(request.name);
    // esbuild drops a suffix only when no file has the whole name.
    for (const name of new Set([request.name, request.name.slice(0, end)]))
      for (const place of this.reached({ ...request, name }, kind))
        yield* this.files(place, kind);
  }

  private *reached(
    request: LookupRequest,
    kind: ImportKind,
  ): Generator<ImportPlace> {
    const { name, directory } = request;
    if (/^\.\.?(?:\/|$)/.test(name)) {
      yield* this.places.of(request, kind, undefined);
      return;
    }
    const [config, other] = this.configs.settings(directory) ?? [];
    // Two results of one configuration do not tell which one esbuild used.
    if (!config || other) return;
    if (
      namedPackage(name) &&
      !besideStyle(name, kind) &&
      !config.baseUrl &&
      usedPaths(config, name).next().done
    )
      return;
    this.pnp.read();
    yield* this.places.of(request, kind, config);
    if (name.startsWith("#")) yield* this.imported(request, kind);
    for (const places of this.pnpPlaces.of(request, kind, false, (folder) =>
      this.manifest(folder),
    ))
      yield* places;
  }

  private *imported(
    { name, directory }: LookupRequest,
    kind: ImportKind,
  ): Generator<ImportPlace> {
    const own = nearestPackage(this.inputs, directory, false, false, true);
    const { sourceRoot, settings } = this.paths;
    const target =
      own &&
      selectedImport(
        own.directory,
        own.manifest,
        name,
        bundleSelection(resolutionOptions(sourceRoot, settings), kind)
          .conditions,
      );
    if (target) yield { ...target, beside: target.base, clean: true, left: [] };
  }

  private *files(
    { base, beside, exact }: ImportPlace,
    kind: ImportKind,
  ): Generator<string> {
    if (beside !== undefined)
      yield* besideCandidates({ base: beside, exact, kind }, this.orders);
    if (exact) return;
    const manifest = this.manifest(base);
    const { mainFields } = this.paths.settings;
    yield* insideCandidates(
      { base, manifest, kind },
      mainFields,
      this.orders,
      "module",
    );
  }

  private manifest(folder: string): PackageJson | undefined {
    return this.read(path.join(folder, "package.json"));
  }

  private read(file: string): PackageJson | undefined {
    const manifest = this.inputs.packageJson(file, false, false, true);
    // An unreadable manifest hides the order of the files.
    if (!this.inputs.complete) throw new Error("unreadable package metadata");
    return manifest;
  }
}

/** The paths of the imports of an esbuild bundle, also of the names that a template import reaches. */
export function bundleImportLinks(
  metafile: FileMetafile,
  paths: ModulePaths,
  graph: { modules: readonly Module[]; physical: ReadonlyMap<string, string> },
): { importLinks: string[] } {
  const routes = new LinkRoutes(paths);
  const links = new Set<string>();
  const candidates = new BundleCandidates(paths);
  const edges = new MetafileEdges(metafile, paths.sourceRoot);
  for (const [importer, { imports }] of Object.entries(metafile.inputs)) {
    if (
      !path.isAbsolute(importer) ||
      edges.own(importer) ||
      !paths.repositoryOwned(importer)
    )
      continue;
    const directory = path.dirname(importer);
    for (const { external, kind, path: file, original, written } of imports) {
      // esbuild applies an alias before it drops a suffix, so the whole name counts.
      const name = written ?? original;
      if (external || !name) continue;
      const selection = edges.selection(file);
      if (selection.kind !== "physical") continue;
      for (const link of routes.of(
        [name, directory, kind],
        selection.file,
        () => candidates.of(name, directory, kind),
      ))
        links.add(paths.name(link));
    }
  }
  for (const { path: importer, linkedNames = [] } of graph.modules) {
    const directory = path.dirname(graph.physical.get(importer)!);
    for (const [name, module] of linkedNames) {
      const selected = graph.physical.get(module);
      if (selected === undefined) continue;
      const file = path.resolve(directory, name);
      for (const link of routes.of([file], selected, () => [file]))
        links.add(paths.name(link));
    }
  }
  return { importLinks: [...links].sort() };
}
