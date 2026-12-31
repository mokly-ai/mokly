import path from "node:path";

import type { ResolvedConfig } from "vite";

import type { Module } from "../generated/sidecar/Module.js";

import { ConfigInputs } from "./config-inputs.js";
import {
  besideCandidates,
  insideCandidates,
} from "./folder-candidate-order.js";
import { LinkRoutes } from "./link-routes.js";
import { usedPaths } from "./mapped-paths.js";
import type { ModulePaths } from "./module-paths.js";
import { selectedImport, usedExports } from "./package-export-target.js";
import type { PackageJson } from "./package-json.js";
import { nearestPackage, packageDirectories } from "./package-lookup.js";
import { inside } from "./path-scope.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { PnpLocations } from "./pnp-locations.js";
import { namedPackage, packageName, suffixStart } from "./specifier.js";
import type { ViteRequest } from "./vite-plugin.js";
import type { CompiledViteGraph } from "./vite-recipe.js";
import { viteFile } from "./vite-urls.js";

/** Source text that makes Vite write further imports into the module. */
const generatedImports =
  /import\.meta\.glob|import\s*\(\s*(?:\/\*.*?\*\/\s*)?`/s;

/** Each file that Vite tries for an import, in its order. */
class ViteCandidates {
  private readonly inputs = new PhysicalInputs();
  private readonly configs: ConfigInputs;
  private readonly pnp: PnpLocations;
  private readonly orders;
  private readonly mainFields: readonly string[];
  private readonly conditions: ReadonlySet<string>;
  /** What reads the `paths` of a tsconfig: Vite itself, or a plugin before its lookup. */
  private readonly mapping: { native: boolean; plugin: boolean };

  constructor(
    private readonly paths: ModulePaths,
    private readonly root: string,
    { isProduction, plugins }: ResolvedConfig,
    resolve: Pick<
      ResolvedConfig["resolve"],
      "conditions" | "extensions" | "mainFields"
    >,
  ) {
    this.configs = new ConfigInputs(this.inputs, paths, false);
    this.pnp = new PnpLocations(
      this.inputs,
      paths.configurationDirectory,
      paths,
    );
    const { conditions, extensions, mainFields } = resolve;
    this.orders = {
      source: extensions,
      installed: extensions,
      style: extensions,
    };
    this.mainFields = [
      ...mainFields.filter((name) => name !== "browser"),
      "main",
    ];
    this.conditions = new Set([
      "import",
      ...conditions.map((name) =>
        name === "development|production"
          ? isProduction
            ? "production"
            : "development"
          : name,
      ),
    ]);
    this.mapping = {
      native: "tsconfigPaths" in resolve && resolve.tsconfigPaths === true,
      plugin: plugins.some(({ name }) => name === "vite-tsconfig-paths"),
    };
  }

  /** The files for the name that Vite looked up, and then the other targets of its mapping. */
  *of(
    { name, reached }: ViteRequest,
    directory: string,
    selected: string,
  ): Generator<string> {
    if (reached === undefined) return;
    const { native, plugin } = this.mapping;
    yield* this.lookup(reached, native, directory, selected);
    if (reached !== name && plugin)
      yield* this.lookup(name, true, directory, selected);
  }

  private *lookup(
    name: string,
    mapped: boolean,
    directory: string,
    selected: string,
  ): Generator<string> {
    for (const request of new Set([name, name.slice(0, suffixStart(name))]))
      for (const base of this.places(request, mapped, directory, selected))
        yield* this.files(base);
  }

  private *places(
    name: string,
    mapped: boolean,
    directory: string,
    selected: string,
  ): Generator<string> {
    if (/^\.\.?(?:\/|$)/.test(name)) yield path.resolve(directory, name);
    else if (path.isAbsolute(name)) {
      // A URL that starts with a slash names a file below the Vite root.
      yield path.join(this.root, name);
      yield name;
    } else {
      if (mapped) yield* this.mapped(name, directory);
      if (name.startsWith("#")) yield* this.imported(name, directory);
      else if (this.installed(name, directory, selected)) yield selected;
    }
  }

  private *mapped(name: string, directory: string): Generator<string> {
    const [config, other] = this.configs.settings(directory) ?? [];
    if (!config || other) throw new Error("unknown path mapping");
    yield* usedPaths(config, name);
    if (config.baseUrl) yield path.resolve(config.baseUrl, name);
  }

  private *imported(name: string, directory: string): Generator<string> {
    const own = nearestPackage(this.inputs, directory, false, false, true);
    if (!own) return;
    const { conditions } = this;
    const target = selectedImport(
      own.directory,
      own.manifest,
      name,
      conditions,
    );
    if (target) yield target.base;
  }

  /** Whether an installed package, or the own package, has the module under the same name. */
  private installed(
    name: string,
    directory: string,
    selected: string,
  ): boolean {
    if (!namedPackage(name)) return false;
    const identifier = packageName(name);
    const own = nearestPackage(this.inputs, directory, false, false, true);
    if (own?.manifest.first("name") === identifier && usedExports(own.manifest))
      return true;
    return [
      ...packageDirectories(this.paths, name, directory),
      ...[...this.pnp.roots(identifier, directory)].map(
        (root) => root.directory,
      ),
    ].some((folder) => {
      const real = this.inputs.canonicalDirectory(folder, false);
      return real !== undefined && inside(real, selected);
    });
  }

  private *files(base: string): Generator<string> {
    const target = { base, exact: false, kind: "import-statement" as const };
    yield* besideCandidates(target, this.orders);
    const manifest = this.manifest(base);
    // Vite reads the exports of a folder too.
    if (usedExports(manifest) !== undefined)
      throw new Error("unknown folder exports");
    yield* insideCandidates(
      { ...target, manifest },
      this.mainFields,
      this.orders,
      "module",
    );
  }

  private manifest(folder: string): PackageJson | undefined {
    const file = path.join(folder, "package.json");
    const manifest = this.inputs.packageJson(file, false, false, true);
    if (!this.inputs.complete) throw new Error("unreadable package metadata");
    return manifest;
  }
}

/** The paths by which the imports of the Vite graphs reach their modules through a link. */
export function viteImportLinks(
  graphs: readonly CompiledViteGraph[],
): string[] {
  const links = new Set<string>();
  for (const graph of graphs)
    for (const link of graphLinks(graph)) links.add(link);
  return [...links].sort();
}

function* graphLinks({ open, compile }: CompiledViteGraph): Generator<string> {
  const { files, lookup, paths, resolutions } = open.input;
  const { config, environments } = open.setup.server;
  const routes = new LinkRoutes(paths);
  const candidates = new ViteCandidates(
    paths,
    lookup.root,
    config,
    environments.ssr!.config.resolve,
  );
  const modules = new Map(
    compile.modules.map((module) => [module.path, module]),
  );
  for (const [id, imports] of resolutions) {
    const importer = viteFile(id);
    const module =
      importer && paths.repositoryOwned(importer)
        ? modules.get(paths.name(importer))
        : undefined;
    if (!importer || !module) continue;
    const directory = path.dirname(importer);
    const direct = new Set<string>();
    const linked: Array<{
      file: string;
      source: string;
      links: readonly string[];
    }> = [];
    for (const [source, request] of imports) {
      const selected = viteFile(request.target);
      if (!selected) continue;
      const { name, reached } = request;
      const links = routes.of([name, reached, directory], selected, () =>
        candidates.of(request, directory, selected),
      );
      const file = paths.name(selected);
      if (links.length) linked.push({ file, source, links });
      else direct.add(file);
    }
    if (!linked.length) continue;
    const text = Buffer.from(files.get(importer) ?? []).toString("utf8");
    // A plugin can also look up a file. Such a request counts only when the module imports the
    // file, no other request without a link gives it, and the source has the name.
    for (const { file, source, links } of linked)
      if (
        !direct.has(file) &&
        imported(module, file) &&
        (text.includes(source) || generatedImports.test(text))
      )
        for (const link of links) yield paths.name(link);
  }
  // A stylesheet that a module imports for its text keeps the links of its own imports.
  for (const [link, file] of paths.lookups.links)
    if (files.has(file)) yield paths.name(link);
}

function imported({ imports, valueImports = [] }: Module, file: string) {
  return imports.includes(file) || valueImports.includes(file);
}
