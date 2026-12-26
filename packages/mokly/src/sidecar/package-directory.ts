import fs from "node:fs/promises";
import path from "node:path";

import type { PluginBuild, ResolveOptions, ResolveResult } from "esbuild";

import type { ModulePaths } from "./module-paths.js";
import { PackageScope } from "./package-scope.js";
import { inside, logical } from "./path-scope.js";
import { bareSpecifier, packageName, suffixStart } from "./specifier.js";

const caches = new WeakMap<ModulePaths, Map<string, Promise<string>>>();

/** Repeat esbuild's lookup inside the package after applying the authored alias once. */
export async function resolveInPackage(
  build: PluginBuild,
  name: string,
  directory: string,
  options: ResolveOptions,
): Promise<ResolveResult> {
  const lookup = { ...options, resolveDir: directory };
  const { alias, conditions, mainFields, platform, resolveExtensions } =
    build.initialOptions;
  if (
    !Object.keys(alias ?? {}).some(
      (key) => name === key || name.startsWith(key + "/"),
    )
  )
    return build.resolve(name, lookup);

  let resolved: ResolveResult | undefined;
  await build.esbuild.build({
    absWorkingDir: directory,
    stdin: { contents: "" },
    bundle: true,
    write: false,
    logLevel: "silent",
    ...(conditions && { conditions }),
    ...(mainFields && { mainFields }),
    ...(platform && { platform }),
    ...(resolveExtensions && { resolveExtensions }),
    plugins: [
      {
        name: "mokly-workspace-package",
        setup(builder) {
          builder.onStart(async () => {
            resolved = await builder.resolve(name, lookup);
          });
        },
      },
    ],
  });
  if (!resolved) throw new Error("workspace package lookup did not run");
  return resolved;
}

/** Map a bare importer's position into the selected installation repository. */
export function importerDirectory(
  paths: ModulePaths,
  name: string,
  directory: string,
): string {
  if (
    !paths.dependencyRoot ||
    !bareSpecifier(name) ||
    !paths.repositoryOwned(directory) ||
    Object.keys(paths.settings.aliases).some(
      (key) => name === key || name.startsWith(key + "/"),
    )
  )
    return directory;
  return path.resolve(
    paths.dependencyRoot,
    logical(paths.sourceRoot, directory),
  );
}

/**
 * Resolve an import at its importer. A base import that finds no file of its own
 * side resolves from a package scope, so a working-tree tsconfig cannot remap it.
 * A name whose suffix esbuild drops has a scope of its own.
 */
export async function resolveFromImporter(
  paths: ModulePaths,
  build: PluginBuild,
  name: string,
  options: ResolveOptions,
): Promise<{ resolved: ResolveResult; directory: string }> {
  const directory = options.resolveDir ?? "";
  const selected = importerDirectory(paths, name, directory);
  const resolved = await build.resolve(name, options);
  const local =
    selected === directory ||
    resolved.external ||
    (!resolved.errors.length &&
      path.isAbsolute(resolved.path) &&
      inside(paths.sourceRoot, await fs.realpath(resolved.path)));
  if (local) return { resolved, directory };
  const scoped = async (scope: string) => {
    const directory = await packageDirectory(paths, selected, scope);
    const lookup = { ...options, resolveDir: directory };
    return { resolved: await build.resolve(name, lookup), directory };
  };
  const whole = await scoped(name);
  const bare = name.slice(0, suffixStart(name));
  const found = !whole.resolved.errors.length && !whole.resolved.suffix;
  return found || bare === name ? whole : scoped(bare);
}

function packageDirectory(
  paths: ModulePaths,
  directory: string,
  specifier: string,
): Promise<string> {
  const name = packageName(specifier);
  let cache = caches.get(paths);
  if (!cache) caches.set(paths, (cache = new Map()));
  const key = JSON.stringify([directory, name]);
  let selected = cache.get(key);
  if (!selected) {
    selected = lookup(paths, directory, name);
    cache.set(key, selected);
  }
  return selected;
}

async function lookup(
  paths: ModulePaths,
  directory: string,
  name: string,
): Promise<string> {
  const roots: string[] = [];
  while (paths.dependencyRoot && inside(paths.dependencyRoot, directory)) {
    if (path.basename(directory) !== "node_modules")
      roots.push(path.join(directory, "node_modules"));
    if (directory === paths.dependencyRoot) break;
    directory = path.dirname(directory);
  }
  roots.push(...paths.dependencyRoots);
  const extensions = paths.settings.resolveExtensions.length
    ? paths.settings.resolveExtensions
    : [".tsx", ".ts", ".jsx", ".js", ".css", ".json"];
  for (const root of new Set(roots)) {
    const pkg = path.join(root, name);
    paths.lookups.file(path.join(pkg, "package.json"));
    paths.lookups.directory(root);
    paths.lookups.directory(pkg);
    const information = await stat(pkg);
    if (information?.isDirectory()) return pkg;
    if (information?.isFile()) return root;
    for (const extension of extensions)
      if ((await stat(pkg + extension))?.isFile()) return root;
  }
  return path.join(paths.dependencyRoot!, "node_modules");
}

async function stat(file: string) {
  try {
    return await fs.stat(file);
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      ["ENOENT", "ENOTDIR"].includes(String(error.code))
    )
      return undefined;
    throw error;
  }
}

/** The module of a source file that replaces the build of its package. */
export async function sourceModule(source: {
  file: string;
  targets: readonly string[];
}) {
  const scope = new PackageScope();
  const effects = await Promise.all(
    source.targets.map((target) => scope.sideEffects(target).catch(() => true)),
  );
  return {
    errors: [],
    path: source.file,
    namespace: "file",
    sideEffects: effects.some(Boolean),
    workspaceSource: true as const,
  };
}
