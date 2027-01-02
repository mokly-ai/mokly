import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import type { PluginBuild, ResolveOptions, ResolveResult } from "esbuild";

import type { ModulePaths } from "./module-paths.js";
import {
  importerDirectory,
  resolveFromImporter,
  resolveInPackage,
  sourceModule,
} from "./package-directory.js";
import { bundleSelection } from "./package-export-target.js";
import { requireRoots } from "./package-lookup.js";
import { inside, logical } from "./path-scope.js";
import { bareSpecifier, suffixStart, withoutSuffix } from "./specifier.js";
import {
  workspaceImport,
  workspaceImportRequest,
  workspacePackage,
  workspaceRequest,
  workspaceTarget,
} from "./workspace-imports.js";
import type { WorkspacePackage } from "./workspace-imports.js";

interface ImportResult extends ResolveResult {
  workspaceSource?: true;
  workspaceTarget?: string;
}

interface RequireResult {
  file: string;
  declaredTarget?: string;
}

interface RequireLookup {
  packageResolvers?: NodeJS.Require[];
  options?: Parameters<NodeJS.RequireResolve>[1];
  reportTarget?: boolean;
  resolver?: (file: string) => NodeJS.Require;
  conditions?: ReadonlySet<string>;
}

/**
 * Resolve an import. esbuild gives no suffix for an import that it cannot find,
 * so a package without its build is found again by the name without the suffix.
 * An alias of only that name does not apply, as in esbuild.
 */
export async function resolveImport(
  paths: ModulePaths,
  build: PluginBuild,
  name: string,
  options: ResolveOptions,
): Promise<ImportResult> {
  const resolved = await resolveName(paths, build, name, options);
  const bare = name.slice(0, suffixStart(name));
  if (
    !resolved.errors.length ||
    bare === name ||
    Object.hasOwn(paths.settings.aliases, bare)
  )
    return resolved;
  const file = await resolveName(paths, build, bare, options);
  if (file.errors.length) return resolved;
  return { ...file, suffix: name.slice(bare.length) };
}

/** Keep source-side tsconfig paths, then resolve packages at the matching tier position. */
async function resolveName(
  paths: ModulePaths,
  build: PluginBuild,
  name: string,
  options: ResolveOptions,
): Promise<ImportResult> {
  const native = await resolveFromImporter(paths, build, name, options);
  const { directory } = native;
  let resolved: ImportResult = native.resolved;
  if (
    resolved.external ||
    !bareSpecifier(name) ||
    (!resolved.errors.length &&
      (resolved.namespace !== "file" || !path.isAbsolute(resolved.path)))
  )
    return resolved;

  const request = workspaceImportRequest(
    paths,
    withoutSuffix(name, resolved.suffix),
    directory,
    build.initialOptions,
    resolved.errors.length ? undefined : resolved.path,
  );
  if (!request) return resolved;
  const { pkg } = request;
  let nativeRoot = pkg.installation;
  const original = resolved;
  if (pkg.retry) {
    nativeRoot = pkg.root;
    resolved = await resolveInPackage(
      build,
      workspaceRequest(pkg) + original.suffix,
      pkg.root,
      options,
    );
    if (!resolved.errors.length && path.isAbsolute(resolved.path))
      paths.workspaceLookups.nativeTarget(resolved.path);
  }
  if (!resolved.errors.length) {
    if (!path.isAbsolute(resolved.path) || resolved.external) return resolved;
    return {
      ...resolved,
      workspaceTarget: workspaceTarget(paths, pkg, resolved.path, nativeRoot),
    };
  }

  const source = workspaceImport(
    paths,
    pkg,
    request.name,
    bundleSelection(build.initialOptions, options.kind),
  );
  if (original.errors.length) resolved = original;
  if (source === undefined) return resolved;
  return {
    ...resolved,
    ...(await sourceModule(source)),
    suffix: original.suffix,
  };
}

/** The module of an import. With its folder, the used dependency folder is recorded. */
export async function importPath(
  paths: ModulePaths,
  name: string,
  resolved: ImportResult,
  directory?: string,
): Promise<string> {
  const file = resolved.workspaceSource
    ? resolved.path
    : await paths.resolve(resolved.path, name, resolved.workspaceTarget);
  const found = withoutSuffix(name, resolved.suffix);
  if (directory !== undefined)
    await paths.dependencyUsage.resolved(found, directory, file);
  return file;
}

export function errorCode(error: unknown): unknown {
  return error && typeof error === "object" && "code" in error
    ? error.code
    : undefined;
}

function requireSource(
  paths: ModulePaths,
  name: string,
  directory: string,
  resolvers: NodeJS.Require[],
  error: unknown,
  lookup: RequireLookup,
): RequireResult {
  const pkg = workspacePackage(
    paths,
    name,
    directory,
    requireRoots(name, resolvers, lookup.options),
  );
  if (!pkg || (!pkg.retry && errorCode(error) !== "MODULE_NOT_FOUND"))
    throw error;
  return retryRequire(paths, pkg, name, error, lookup);
}

/** Keep Node's native build in a workspace package. Only a bare name tries package roots. */
export function resolveRequire(
  paths: ModulePaths,
  name: string,
  directory: string,
  native: NodeJS.Require,
  lookup: RequireLookup = {},
): RequireResult {
  const { options, packageResolvers = [], reportTarget } = lookup;
  const resolvers = bareSpecifier(name)
    ? [native, ...packageResolvers]
    : [native];
  let missing: unknown;
  for (const resolver of resolvers) {
    let selected: string;
    try {
      selected = resolver.resolve(name, options);
    } catch (error) {
      if (errorCode(error) === "ERR_PACKAGE_PATH_NOT_EXPORTED")
        return requireSource(paths, name, directory, [resolver], error, lookup);
      if (errorCode(error) !== "MODULE_NOT_FOUND") throw error;
      missing ??= error;
      continue;
    }
    if (
      !path.isAbsolute(selected) ||
      (!reportTarget && inside(paths.sourceRoot, selected))
    )
      return { file: paths.resolveSync(selected, name) };
    const pkg = workspacePackage(
      paths,
      name,
      directory,
      requireRoots(name, [resolver], options),
      selected,
    );
    if (!pkg) return { file: paths.resolveSync(selected, name) };
    if (pkg.retry) return retryRequire(paths, pkg, name, undefined, lookup);
    const declaredTarget = workspaceTarget(
      paths,
      pkg,
      selected,
      pkg.installation,
    );
    return {
      file: paths.resolveSync(selected, name, declaredTarget),
      declaredTarget,
    };
  }
  return requireSource(paths, name, directory, resolvers, missing, lookup);
}

function retryRequire(
  paths: ModulePaths,
  pkg: WorkspacePackage,
  name: string,
  original: unknown,
  { reportTarget, resolver = createRequire, conditions }: RequireLookup,
): RequireResult {
  const request = pkg.retry ? workspaceRequest(pkg) : undefined;
  let error = original;
  if (request !== undefined) {
    try {
      const own = resolver(path.join(pkg.root, "package.json"));
      const selected = own.resolve(request);
      paths.workspaceLookups.nativeTarget(selected);
      const file = paths.resolveSync(selected, name);
      return reportTarget
        ? {
            file,
            declaredTarget: workspaceTarget(paths, pkg, selected, pkg.root),
          }
        : { file };
    } catch (failure) {
      if (errorCode(failure) !== "MODULE_NOT_FOUND") throw failure;
      error = failure;
    }
  }
  const selection = { mainFields: ["main"], ...(conditions && { conditions }) };
  const source = workspaceImport(paths, pkg, name, selection);
  if (source !== undefined) return { file: source.file };
  throw error;
}

/** Synchronous runtime requires keep source reads local and map bare package lookups. */
export function sideRequire(paths: ModulePaths, file: string): NodeJS.Require {
  file = path.join(realpathSync(path.dirname(file)), path.basename(file));
  const local = path.dirname(file);
  const native = createRequire(file);
  const resolve = (
    name: string,
    options?: Parameters<NodeJS.RequireResolve>[1],
  ) => {
    try {
      const original = native.resolve(name, options);
      if (
        !path.isAbsolute(original) ||
        inside(paths.sourceRoot, realpathSync(original))
      )
        return paths.resolveSync(original, name);
    } catch (error) {
      if (errorCode(error) === "ERR_PACKAGE_PATH_NOT_EXPORTED")
        return requireSource(paths, name, local, [native], error, { options })
          .file;
      if (errorCode(error) !== "MODULE_NOT_FOUND") throw error;
    }
    const directory = importerDirectory(paths, name, local);
    const resolver = createRequire(path.join(directory, path.basename(file)));
    return resolveRequire(paths, name, directory, resolver, { options }).file;
  };
  const require = Object.assign(
    (name: string) => native(resolve(name)),
    native,
  ) as NodeJS.Require;
  require.resolve = Object.assign(resolve, { paths: native.resolve.paths });
  return require;
}

/** A dependency beneath an importer retains its repository-relative graph name. */
export function dependencyDirectory(
  root: string | undefined,
  file: string,
): string | undefined {
  if (!root || !inside(root, file)) return undefined;
  const parts = logical(root, file).split("/");
  const index = parts.indexOf("node_modules");
  return index < 0 ? undefined : path.join(root, ...parts.slice(0, index + 1));
}
