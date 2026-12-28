import path from "node:path";

import type { SourcePackage } from "../generated/sidecar/SourcePackage.js";

import type { LayoutFacts } from "./layout-facts.js";
import { parsePackageJson } from "./package-json.js";
import { inside, logical, sourceFile } from "./path-scope.js";
import { WorkspaceLayouts } from "./workspace-layouts.js";
import type { LayoutFiles } from "./workspace-layouts.js";

export interface WorkspaceSourceFiles extends LayoutFiles {
  manifest(file: string, record: boolean): string | null | undefined;
  buildTarget(file: string): boolean;
  candidate(file: string): string | undefined;
  /** Record every fact of a layout lookup, also when no layout matches. */
  layout(facts: LayoutFacts): void;
}

interface WorkspacePackage {
  root: string;
  name: string;
  selfReference: boolean;
}

interface PackageScope {
  package: WorkspacePackage | null;
  /** The manifests that decide the package, in lookup order. */
  manifests: readonly string[];
}

const buildFolders = new Set(["dist", "lib", "build", "out"]);
const javascript = new Set([".js", ".mjs", ".cjs"]);
/** A resolve extension that ends in a script extension. */
export const scriptExtension = /\.(tsx|ts|jsx|js|mts|cts|mjs|cjs)$/;
const defaultExtensions = [".tsx", ".ts", ".jsx", ".js"];

/** Resolve built targets against the package layout on one source side. */
export class WorkspaceSources {
  /** The source that replaced each built file. */
  readonly remapped = new Map<string, string>();
  private readonly packages = new Map<string, PackageScope>();
  private readonly layouts: WorkspaceLayouts;
  private readonly overrides: readonly Record<string, SourcePackage>[];

  constructor(
    private readonly root: string,
    private readonly extensions: readonly string[],
    private readonly files: WorkspaceSourceFiles,
    overrides?: readonly Record<string, SourcePackage>[],
  ) {
    this.layouts = new WorkspaceLayouts(root, files);
    this.overrides =
      overrides?.filter((packages) => Object.keys(packages).length > 0) ?? [];
  }

  source(file: string): string | undefined {
    const source = this.layoutSource(file);
    if (source !== undefined) this.remapped.set(file, source);
    return source;
  }

  private layoutSource(file: string): string | undefined {
    const pkg = this.package(file);
    if (pkg === null) return undefined;
    const { root, name } = pkg;
    const relative = logical(root, file);
    for (const entries of this.overrides) {
      const layout = Object.hasOwn(entries, name) ? entries[name] : undefined;
      if (layout === undefined) continue;
      this.files.buildTarget(file);
      if (layout === false) return undefined;
      const mapped = overridePath(root, relative, layout);
      if (mapped === undefined) continue;
      const candidate = this.sourceFile(mapped);
      if (candidate !== undefined) return candidate;
    }
    return this.detectedSource(file, root, relative);
  }

  /** A failed target can use a layout only below a package subfolder. */
  overrideHint(file: string): string | undefined {
    const pkg = this.package(file);
    if (
      pkg &&
      path.dirname(file) !== pkg.root &&
      !this.overrides.some(
        (entries) =>
          Object.hasOwn(entries, pkg.name) && entries[pkg.name] === false,
      )
    )
      return pkg.name;
  }

  private detectedSource(
    file: string,
    root: string,
    relative: string,
  ): string | undefined {
    const { folders, facts } = this.layouts.read(root);
    this.files.layout(facts);
    const top = relative.split("/")[0];
    const convention =
      top && buildFolders.has(top)
        ? { outDir: path.join(root, top), rootDir: path.join(root, "src") }
        : undefined;
    const layouts = folders
      .map((layout) => layout ?? convention)
      .filter((layout) => layout !== undefined)
      .filter(({ outDir }) => file !== outDir && inside(outDir, file));
    if (convention || layouts.length)
      for (const input of facts.configurations()) this.files.metadata(input);
    for (const { outDir, rootDir } of layouts) {
      const source = this.sourceFile(
        path.join(rootDir, path.relative(outDir, file)),
      );
      if (source !== undefined) return source;
    }
  }

  private sourceFile(source: string): string | undefined {
    const extension = path.extname(source);
    if (!javascript.has(extension)) return this.candidate(source);

    const stem = source.slice(0, -extension.length);
    const extensions = this.extensions.length
      ? this.extensions
      : defaultExtensions;
    for (const extension of extensions) {
      if (!scriptExtension.test(extension)) continue;
      const candidate = this.candidate(stem + extension);
      if (candidate !== undefined) return candidate;
    }
  }

  private candidate(file: string): string | undefined {
    if (!this.repositoryFile(file)) return undefined;
    const real = this.files.candidate(file);
    return real !== undefined && this.repositoryFile(real) ? real : undefined;
  }

  private repositoryFile(file: string): boolean {
    return sourceFile(this.root, file);
  }

  package(file: string): WorkspacePackage | null {
    return this.repositoryFile(file)
      ? this.packageScope(path.dirname(file)).package
      : null;
  }

  private packageScope(directory: string): PackageScope {
    const cached = this.packages.get(directory);
    if (cached !== undefined) {
      for (const file of cached.manifests) this.files.metadata(file);
      return cached;
    }
    const file = path.join(directory, "package.json");
    const manifest = this.files.manifest(file, true);
    let scope: PackageScope = { package: null, manifests: [file] };
    if (manifest === undefined) {
      const parent = path.dirname(directory);
      if (directory !== this.root && parent !== directory) {
        const above = this.packageScope(parent);
        scope = { ...above, manifests: [file, ...above.manifests] };
      }
    } else if (manifest !== null)
      scope.package = this.namedPackage(directory, manifest);
    this.packages.set(directory, scope);
    return scope;
  }

  /** The first value of a repeated field counts, as in esbuild and `mokly-css`. */
  private namedPackage(
    root: string,
    contents: string,
  ): WorkspacePackage | null {
    try {
      const manifest = parsePackageJson(contents, ["name", "exports"]);
      const [name] = manifest.values("name");
      const [exports] = manifest.values("exports");
      if (typeof name === "string" && name.length > 0)
        return { root, name, selfReference: Boolean(exports) };
    } catch {
      return null;
    }
    return null;
  }
}

function overridePath(
  root: string,
  relative: string,
  folders: Record<string, string>,
): string | undefined {
  let build = "";
  let source: string | undefined;
  for (const [folder, destination] of Object.entries(folders)) {
    if (folder.length > build.length && relative.startsWith(`${folder}/`)) {
      build = folder;
      source = destination;
    }
  }
  if (source !== undefined)
    return path.join(root, source, relative.slice(build.length + 1));
}
