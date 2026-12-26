import path from "node:path";

import type { ImportKind, Metafile, Plugin } from "esbuild";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import type { CaptureDurability } from "./capture-durability.js";
import { CapturedSelection } from "./captured-selection.js";
import { ConfigInputs } from "./config-inputs.js";
import { ImportPlaces, besideStyle } from "./import-places.js";
import { mappedPaths } from "./mapped-paths.js";
import { MetafileEdges } from "./metafile-edges.js";
import type { ModulePaths } from "./module-paths.js";
import { OrderedInputs } from "./ordered-inputs.js";
import type { PackageJson } from "./package-json.js";
import { nearestPackage, packageDirectories } from "./package-lookup.js";
import {
  packageFolderCandidates,
  packageMainTargets,
  packageMapTargets,
  packageTarget,
} from "./package-map.js";
import { rendererFiles } from "./part-renderers.js";
import { PathSpellings } from "./path-spellings.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { PlanCandidates } from "./plan-candidates.js";
import { PnpInputs } from "./pnp-inputs.js";
import { resolutionRequest } from "./resolution-request.js";
import type { LookupRequest } from "./resolution-request.js";
import { bareSpecifier, packageName } from "./specifier.js";
import { previewModules, probePreviews } from "./storybook-folders.js";
import type { PreviewProbe } from "./storybook-folders.js";

/** Snapshot exact file paths and mapped candidate directories before esbuild resolves an edge. */
export class ResolutionEvidence {
  readonly physical: PhysicalInputs;
  readonly candidates: PlanCandidates;
  private readonly configs: ConfigInputs;
  private readonly ordered: OrderedInputs;
  private readonly packages = new Set<string>();
  private readonly aliases: Array<[string, string]>;
  private readonly aliasDirectory: string;
  private readonly pnp: PnpInputs;

  constructor(
    private readonly params: BundleParams,
    private readonly paths: ModulePaths,
    durability?: CaptureDurability,
  ) {
    this.candidates = new PlanCandidates(paths.settings);
    this.physical = new PhysicalInputs(
      durability,
      this.candidates,
      new PathSpellings(),
    );
    this.configs = new ConfigInputs(this.physical, paths);
    this.aliases = Object.entries(paths.settings.aliases).sort(
      ([a], [b]) => b.length - a.length,
    );
    this.aliasDirectory = path.resolve(
      params.sourceRoot,
      params.configurationDirectory,
    );
    this.pnp = new PnpInputs(
      this.physical,
      this.aliasDirectory,
      paths,
      this.configs,
    );
    this.ordered = new OrderedInputs(
      this.physical,
      this.candidates,
      paths.settings,
      new ImportPlaces(this.physical, paths, this.pnp.locations),
    );
  }

  readonly plugin: Plugin = {
    name: "mokly-reuse-evidence",
    setup: (build) => {
      build.onResolve({ filter: /.*/ }, async (args) => {
        await this.record(args.path, args.resolveDir, args.kind);
        return undefined;
      });
    },
  };

  async prepare(): Promise<PreviewProbe> {
    const previews = await probePreviews(this.params, this.physical);
    for (const file of [
      ...this.params.entryFiles,
      ...this.params.storiesFiles,
      ...rendererFiles(this.params),
    ])
      this.candidate(path.resolve(this.params.sourceRoot, file));
    for (const [, file] of previewModules(previews.selections))
      this.candidate(path.resolve(this.params.sourceRoot, file));
    this.configs.scope(
      path.resolve(this.params.sourceRoot, this.params.configurationDirectory),
    );
    this.configs.manifest(this.params.sourceRoot);
    return previews;
  }

  peers(peers: Readonly<Record<string, string | null>>): void {
    for (const [name, file] of Object.entries(peers)) {
      if (!file) continue;
      const boundary = path.join("node_modules", packageName(name));
      for (let directory = path.dirname(file); this.physical.complete;) {
        const manifest = path.join(directory, "package.json");
        const json = this.physical.json(manifest, true);
        if (
          json?.name === packageName(name) ||
          directory.endsWith(path.sep + boundary)
        ) {
          break;
        }
        const parent = path.dirname(directory);
        if (parent === directory) {
          this.physical.complete = false;
          break;
        }
        directory = parent;
      }
    }
  }

  record(
    name: string,
    directory: string,
    kind: ImportKind = "import-statement",
  ): Promise<void> {
    const request = resolutionRequest(
      name,
      directory,
      this.aliases,
      this.aliasDirectory,
    );
    if (!this.physical.complete || request.kind !== "lookup")
      return Promise.resolve();
    ({ name, directory } = request);
    if (!path.isAbsolute(directory)) {
      this.physical.complete = false;
      return Promise.resolve();
    }
    return this.physical.request(name, directory, kind, () => {
      const entries = this.capture(name, directory);
      const single = !!this.pnp.locations.file || besideStyle(name, kind);
      if (entries || (single && bareSpecifier(name)))
        this.order(request, kind, entries);
    });
  }

  /** Each possible configuration of a folder has its own order. */
  private order(request: LookupRequest, kind: ImportKind, entries: boolean) {
    const configs = this.configs.scope(request.directory);
    for (const config of configs.length ? configs : [undefined])
      this.ordered.record(request, kind, config, entries);
  }

  private candidate(base: string): void {
    if (!this.physical.complete) return;
    this.candidates.candidate(base);
    const extension = path.extname(base).toLowerCase();
    if (
      !extension ||
      [".js", ".jsx", ".mjs", ".cjs"].includes(extension) ||
      !this.physical.exactFile(base)
    )
      this.physical.candidate(base);
    this.configs.manifest(path.dirname(base));
    this.configs.manifest(base);
    this.configs.scope(path.dirname(base));
    this.configs.scope(base);
  }

  /** Record a folder that an import can name, and say whether a manifest gives it entry files. */
  private folder(base: string): boolean {
    this.candidate(base);
    return !!this.physical.capturedPackage(path.join(base, "package.json"));
  }

  /** Whether the entry files of a folder need the order of the lookup. */
  private capture(name: string, directory: string): boolean {
    const configs = this.configs.scope(directory);
    for (const config of configs) this.candidates.request(name, config);
    this.configs.manifest(directory);
    if (
      name.startsWith("#") ||
      (!path.isAbsolute(name) && /^[a-z]+:/i.test(name)) ||
      name.includes("*")
    )
      throw new Error("unsupported module specifier");
    const absolute = path.isAbsolute(name);
    if (!bareSpecifier(name) && !absolute)
      return this.folder(path.resolve(directory, name));
    let entries = false;
    for (const config of configs)
      for (const target of mappedPaths(config, name, "all"))
        entries = this.folder(target) || entries;
    if (absolute) return this.folder(path.resolve(directory, name)) || entries;
    for (const { baseUrl } of configs)
      if (baseUrl)
        entries = this.folder(path.resolve(baseUrl, name)) || entries;
    const own = nearestPackage(this.physical, directory);
    if (own?.manifest.values("name").includes(packageName(name)))
      this.targets(own.directory, name, own.manifest);
    this.pnp.capture(name, directory, (pkg, manifest) =>
      this.targets(pkg, name, manifest),
    );
    for (const pkg of packageDirectories(this.paths, name, directory)) {
      if (!this.physical.complete) break;
      entries = this.package(pkg, name) || entries;
    }
    return entries;
  }

  private package(pkg: string, name: string): boolean {
    this.candidate(pkg);
    const base = path.join(pkg, name.slice(packageName(name).length));
    const entries = this.folder(base) && base !== pkg;
    const key = JSON.stringify([pkg, name]);
    if (this.packages.has(key) || !this.physical.complete) return entries;
    this.packages.add(key);
    const manifest = this.physical.packageJson(path.join(pkg, "package.json"));
    if (manifest) this.targets(pkg, name, manifest);
    return entries;
  }

  private targets(pkg: string, name: string, manifest: PackageJson): void {
    for (const target of packageMainTargets(
      pkg,
      manifest,
      this.paths.settings.mainFields,
    ))
      this.candidate(target);
    const subpath = name.slice(packageName(name).length);
    for (const value of manifest.values("exports"))
      for (const { target, folder } of packageMapTargets(
        value,
        subpath ? "." + subpath : ".",
      )) {
        const base = packageTarget(pkg, target);
        if (folder) {
          this.candidates.unproved();
          this.pnp.covered(pkg);
          for (const candidate of packageFolderCandidates(
            base,
            this.physical,
            this.paths.settings.mainFields,
          ))
            this.candidate(candidate);
        } else this.candidate(base);
      }
  }

  finish(metafile: Metafile) {
    this.candidates.metafile(metafile);
    this.pnp.finish(metafile, this.aliases);
    this.selections(metafile);
    return this.physical.finish();
  }

  /** The evidence must describe the files from which esbuild selected each module. */
  private selections(metafile: Metafile): void {
    const edges = new MetafileEdges(metafile, this.paths.sourceRoot);
    const captured = new CapturedSelection(
      this.physical,
      this.paths,
      this.configs,
      this.pnp.locations,
    );
    for (const [file, input] of Object.entries(metafile.inputs)) {
      if (!path.isAbsolute(file)) continue;
      const own = edges.own(file);
      for (const edge of input.imports) {
        if (edge.external) continue;
        const request =
          edge.original === undefined
            ? undefined
            : resolutionRequest(
                edge.original,
                path.dirname(file),
                this.aliases,
                this.aliasDirectory,
              );
        if (!request || request.kind === "builtin")
          this.physical.complete = false;
        if (!this.physical.complete) return;
        if (own || request?.kind !== "lookup") continue;
        const selection = edges.selection(edge.path);
        if (
          selection.kind === "physical" &&
          captured.contradicts(request, edge.kind, selection.file)
        )
          this.physical.complete = false;
      }
    }
  }
}
