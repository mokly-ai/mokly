import { existsSync, realpathSync } from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import type {
  LoadFnOutput,
  LoadHookContext,
  ResolveFnOutput,
  ResolveHookContext,
} from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getCallSites } from "node:util";

import type { ModulePaths } from "./module-paths.js";
import { packageImport } from "./package-import-target.js";
import { nearestPackage } from "./package-lookup.js";
import { inside, logical } from "./path-scope.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { bareSpecifier } from "./specifier.js";
import { viteMissingImport } from "./vite-lookup-paths.js";
import { wroteFile } from "./vite-written-files.js";

export interface NodeResolve {
  next(specifier: string, context: ResolveHookContext): ResolveFnOutput;
  /** Resolve with `createRequire` outside the hook, which would run again. */
  native<T>(run: () => T): T;
}

/** Whether a side reads its repository files from another folder than the working tree. */
export function mappedSide(paths: ModulePaths): boolean {
  return paths.repositoryRoots.some((root) => root !== paths.sourceRoot);
}

/** Whether a `require` asks for the module. Node lists its own conditions before custom ones. */
export function required(conditions: Iterable<string>): boolean {
  const [first] = conditions;
  return first === "require";
}

/**
 * Keep the native `require` of a CommonJS module that an `import` loads. When a
 * hook gives the source, a release without `mixedLoadHooksSupported` otherwise
 * looks up its packages before any hook runs. Without a source, Node uses the
 * native one. The native one skips asynchronous loaders of the project, and it
 * cannot load a module that only a hook knows, without a file.
 */
export function nativeRequire(
  url: string,
  { conditions }: LoadHookContext,
  loaded: LoadFnOutput,
): LoadFnOutput {
  const { format, source } = loaded;
  const file = nodeFile(url);
  return format === "commonjs" &&
    source != null &&
    !required(conditions) &&
    file !== undefined &&
    existsSync(file)
    ? { ...loaded, format: "commonjs-sync" }
    : loaded;
}

/** The files of a side that the working tree loads by a path below `node_modules`. */
const linked = new Set<string>();

/**
 * Whether the working tree has this file as part of an installed package, which is
 * so when Node preserves the package link that leads to it.
 */
export function linkedFile(file: string): boolean {
  return linked.has(file);
}

/**
 * Resolve an import of an installed package, or of a repository file that Node
 * loads for one, to the file of this side.
 */
export function resolveNodeFile(
  paths: ModulePaths,
  specifier: string,
  context: ResolveHookContext,
  resolve: NodeResolve,
): ResolveFnOutput {
  const result = selectNodeFile(paths, specifier, context, resolve);
  return sideModule(paths, specifier, context, result);
}

/** The file of this side for a file that Node selected in another repository root. */
export function sideModule(
  paths: ModulePaths,
  specifier: string,
  context: ResolveHookContext,
  result: ResolveFnOutput,
): ResolveFnOutput {
  const file = existingFile(result.url);
  if (file === undefined) return result;
  const query = loaderQuery(result.url);
  // Node keeps the path through a package link with `--preserve-symlinks`.
  const real = realpathSync.native(file);
  const installed = (file: string) =>
    file.split(path.sep).includes("node_modules");
  if (installed(real) || paths.dependencyDirectory(real)) return result;
  const parent = nodeFile(context.parentURL);
  const link =
    installed(file) ||
    ((/^(\.|file:)/.test(specifier) || path.isAbsolute(specifier)) &&
      parent !== undefined &&
      linked.has(parent));
  if (inside(paths.sourceRoot, real)) {
    if (link) linked.add(real).add(file);
    return result;
  }
  const root = paths.repositoryRoots.find((root) => inside(root, real));
  if (root === undefined) return result;
  let mapped;
  try {
    mapped = paths.resolveSync(real, specifier, undefined, {
      mappedTargetHint: true,
    });
  } catch (error) {
    // An installed package can make a module in the working tree, which no commit has.
    if (wroteFile(real)) return result;
    throw error;
  }
  const [target, source] = [logical(root, real), paths.name(mapped)];
  if (source !== target && !query && !loadable(mapped))
    throw new Error(
      `module ${target} has no build in this side, and Node cannot load its source ${source}`,
    );
  if (link) linked.add(mapped);
  const url = pathToFileURL(mapped + query);
  ({ search: url.search, hash: url.hash } = new URL(result.url));
  // The package of this side decides the format, not the package that Node selected.
  return { url: url.href, shortCircuit: true };
}

/** A package import of a file of this side starts at the matching folder of the installation. */
export function selectNodeFile(
  paths: ModulePaths,
  specifier: string,
  context: ResolveHookContext,
  { next, native }: NodeResolve,
): ResolveFnOutput {
  const parent = nodeFile(context.parentURL);
  if (
    !paths.dependencyRoot ||
    parent === undefined ||
    !inside(paths.sourceRoot, parent) ||
    isBuiltin(specifier) ||
    !(bareSpecifier(specifier) || specifier.startsWith("#"))
  )
    return next(specifier, context);
  const require = required(context.conditions);
  const query = loaderQuery(context.parentURL);
  try {
    const local = next(specifier, context);
    const file = nodeFile(local.url);
    if (file === undefined || inside(paths.sourceRoot, file)) return local;
    // Another result than the default one comes from the `paths` of `require.resolve`.
    const name = parent + query;
    if (require && native(() => defaultFile(name, specifier)) !== file)
      return local;
  } catch (error) {
    // `tsx` also tries a missing `#` import with extensions, which the manifest does not name.
    if (!viteMissingImport(error) && !(query && undefinedImport(error)))
      throw error;
  }
  let importer = parent;
  if (specifier.startsWith("#")) {
    // The manifest of this side names the package, and Node looks it up from its folder.
    const own = nearestPackage(new PhysicalInputs(), path.dirname(parent));
    const conditions = new Set(context.conditions);
    const name = own && packageImport(own.manifest, specifier, conditions);
    if (
      !name ||
      !bareSpecifier(name) ||
      !inside(paths.sourceRoot, own.directory)
    )
      return next(specifier, context);
    specifier = name;
    importer = path.join(own.directory, "package.json");
  }
  importer = path.join(
    paths.dependencyRoot,
    logical(paths.sourceRoot, importer),
  );
  // Node ignores another parent URL in the hook of a `require`.
  if (require) {
    const parent = importer + query;
    const name = native(() => createRequire(parent).resolve(specifier));
    return { url: moduleUrl(name), shortCircuit: true };
  }
  const parentURL = pathToFileURL(importer).href;
  return next(specifier, { ...context, parentURL });
}

function defaultFile(parent: string, specifier: string): string | undefined {
  try {
    return nodeFile(moduleUrl(createRequire(parent).resolve(specifier)));
  } catch {
    return undefined;
  }
}

function undefinedImport(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    error.code === "ERR_PACKAGE_IMPORT_NOT_DEFINED"
  );
}

/** Whether Node loads a source that a compiler normally reads. */
export function loadable(file: string): boolean {
  if (/\.[jt]sx$/.test(file)) return false;
  return !/\.[cm]?ts$/.test(file) || !!process.features.typescript;
}

/**
 * The URL that Node gives a hook for the answer of `require.resolve`. A resolver of the
 * project can answer with the name of a builtin module, or with another name without a file.
 */
export function moduleUrl(name: string): string {
  if (isBuiltin(name)) return name.startsWith("node:") ? name : `node:${name}`;
  return path.isAbsolute(name) ? pathToFileURL(name).href : name;
}

/** The file of a module URL without its queries, or nothing for another module. */
export function nodeFile(url: string | undefined): string | undefined {
  if (!url?.startsWith("file:")) return undefined;
  const name = fileURLToPath(url);
  return name.slice(0, name.length - loaderQuery(url).length);
}

/** The file of a module. A hook of the project can also give an address that names no path. */
export function selectedFile(url: string | undefined): string | undefined {
  try {
    return nodeFile(url);
  } catch {
    return undefined;
  }
}

/** The file of a module URL. A loader of the project can also name a module that has no file. */
export function existingFile(url: string | undefined): string | undefined {
  const file = nodeFile(url);
  return file !== undefined && existsSync(file) ? file : undefined;
}

/**
 * The query that `tsx` adds to the name of each file that it loads with `require`.
 * It is a part of the path of the URL. Without it, `tsx` does not load the file.
 */
export function loaderQuery(url: string | undefined): string {
  if (!url?.startsWith("file:")) return "";
  const name = fileURLToPath(url);
  const query = nameQuery(name);
  return query && !existsSync(name) ? query : "";
}

/** The query of `tsx` at the end of a name, or nothing. */
export function nameQuery(name: string): string {
  const [query] = /\?(?:[^/]*&)?namespace=[^/]*$/.exec(name) ?? [""];
  return query;
}

/** The name that `tsx` requires now for the module that calls it. */
let requested: string | undefined;

/**
 * The name when `tsx` itself calls the `require` that calls this. Since 4.23.16, `tsx` requires the
 * first name for the module that calls it, and only the code that calls `require` tells this name
 * from a file name with the same query.
 */
export function loaderName(specifier: string): string | undefined {
  if (!nameQuery(specifier)) return undefined;
  const caller = getCallSites(3)[2]?.scriptName ?? "";
  return /[\\/]node_modules[\\/]/.test(caller) ? specifier : undefined;
}

/** Run the `require` of a module, whose name is a `loaderName` or no such name. */
export function requireLoaderName<T>(
  name: string | undefined,
  run: () => T,
): T {
  const outer = requested;
  requested = name;
  try {
    return run();
  } finally {
    requested = outer;
  }
}

/**
 * Whether `tsx` loads the import. It adds its query to the first name itself, in its own
 * module or without an importer, and the modules that it loads have the query. Its loader
 * for ES modules has a query of its own. Another name with a `?` is a file name.
 */
export function loaderImport(
  specifier: string,
  parentURL: string | undefined,
): boolean {
  return (
    loaderQuery(parentURL) !== "" ||
    /[?&]tsx-namespace=/.test(parentURL ?? "") ||
    (nameQuery(specifier) !== "" &&
      (!parentURL ||
        parentURL.includes("/node_modules/") ||
        specifier === requested))
  );
}
