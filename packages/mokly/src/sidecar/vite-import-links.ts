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
import type { CompiledViteGraph } from "./vite-recipe.js";
import { viteFile } from "./vite-urls.js";

/** The plugins whose lookup Mokly can follow. */
const knownPlugin =
  /^(?:vite:|builtin:|native:|mokly|(?:alias|vite-tsconfig-paths)$)/;

/** Source text that makes Vite write further imports into the module. */
const generatedImports =
  /import\.meta\.glob|import\s*\(\s*(?:\/\*.*?\*\/\s*)?`/s;

/** Each file that Vite tries for an import, in its order. The name comes after each alias. */
class ViteCandidates {
  private readonly inputs = new PhysicalInputs();
  private readonly configs: ConfigInputs;
  private readonly pnp: PnpLocations;
  private readonly orders;
  private readonly mainFields: readonly string[];
  private readonly conditions: ReadonlySet<string>;
  private readonly mapping: "none" | "used" | "unknown";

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
    const mapped =
      ("tsconfigPaths" in resolve && resolve.tsconfigPaths === true) ||
      plugins.some(({ name }) => name === "vite-tsconfig-paths");
    // A plugin with a lookup of its own can answer before the mapping.
    this.mapping = !mapped
      ? "none"
      : plugins.some(
            ({ name, resolveId }) => resolveId && !knownPlugin.test(name),
          )
        ? "unknown"
        : "used";
  }

  *of(name: string, directory: string, selected: string): Generator<string> {
    for (const request of new Set([name, name.slice(0, suffixStart(name))]))
      for (const base of this.places(request, directory, selected))
        yield* this.files(base);
  }

  private *places(
    name: string,
    directory: string,
    selected: string,
  ): Generator<string> {
    if (/^\.\.?(?:\/|$)/.test(name)) yield path.resolve(directory, name);
    else if (path.isAbsolute(name)) {
      // A URL that starts with a slash names a file below the Vite root.
      yield path.join(this.root, name);
      yield name;
    } else {
      yield* this.mapped(name, directory);
      if (name.startsWith("#")) yield* this.imported(name, directory);
      else if (this.installed(name, directory, selected)) yield selected;
    }
  }

  private *mapped(name: string, directory: string): Generator<string> {
    if (this.mapping === "none") return;
    const [config, other] = this.configs.settings(directory) ?? [];
    if (!config || other) throw new Error("unknown path mapping");
    const targets = [...usedPaths(config, name)];
    if (config.baseUrl) targets.push(path.resolve(config.baseUrl, name));
    if (targets.length && this.mapping === "unknown")
      throw new Error("unknown path mapping");
    yield* targets;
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
  const files = new Set<string>();
  for (const graph of graphs)
    for (const file of graphLinks(graph)) files.add(file);
  return [...files].sort();
}

function graphLinks({ open, compile }: CompiledViteGraph): string[] {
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
    let text: string | undefined;
    const written = (source: string) => {
      text ??= Buffer.from(files.get(importer) ?? []).toString("utf8");
      return text.includes(source) || generatedImports.test(text);
    };
    for (const [source, { name, target }] of imports) {
      const selected = viteFile(target);
      if (!selected) continue;
      routes.add(
        [name, directory],
        selected,
        () => candidates.of(name, directory, selected),
        // A plugin can look up a file that the module does not import.
        () => imported(module, paths.name(selected)) && written(source),
      );
    }
  }
  return routes.names;
}

function imported({ imports, valueImports = [] }: Module, file: string) {
  return imports.includes(file) || valueImports.includes(file);
}
