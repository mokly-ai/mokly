import { realpathSync } from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import type { ResolveFnOutput, ResolveHookContext } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import { bareSpecifier } from "./specifier.js";
import { viteMissingImport } from "./vite-lookup-paths.js";

export interface NodeResolve {
  next(specifier: string, context: ResolveHookContext): ResolveFnOutput;
  /** Resolve with `createRequire` outside the hook, which would run again. */
  native<T>(run: () => T): T;
}

/** Whether a side reads its repository files from another folder than the working tree. */
export function mappedSide(paths: ModulePaths): boolean {
  return paths.repositoryRoots.some((root) => root !== paths.sourceRoot);
}

/**
 * Resolve an import of an installed package, or of a repository file that Node
 * loads for one. A selected file of another repository root becomes the file
 * of this side with the same relative path.
 */
export function resolveNodeFile(
  paths: ModulePaths,
  specifier: string,
  context: ResolveHookContext,
  resolve: NodeResolve,
): ResolveFnOutput {
  const result = select(paths, specifier, context, resolve);
  const file = nodeFile(result.url);
  if (file === undefined || file.split(path.sep).includes("node_modules"))
    return result;
  const real = realpathSync.native(file);
  if (inside(paths.sourceRoot, real) || paths.dependencyDirectory(real))
    return result;
  const root = paths.repositoryRoots.find((root) => inside(root, real));
  if (root === undefined) return result;
  const mapped = paths.resolveSync(real, specifier, undefined, {
    mappedTargetHint: true,
  });
  const [target, source] = [logical(root, real), paths.name(mapped)];
  if (source !== target && !loadable(mapped))
    throw new Error(
      `module ${target} has no build in this side, and Node cannot load its source ${source}`,
    );
  const url = pathToFileURL(mapped);
  ({ search: url.search, hash: url.hash } = new URL(result.url));
  // The package of this side decides the format, not the package that Node selected.
  return { url: url.href, shortCircuit: true };
}

/** A package import of a file of this side starts at the matching folder of the installation. */
function select(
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
  try {
    const local = next(specifier, context);
    const file = nodeFile(local.url);
    if (file === undefined || inside(paths.sourceRoot, file)) return local;
  } catch (error) {
    if (!viteMissingImport(error)) throw error;
  }
  const importer = path.join(
    paths.dependencyRoot,
    logical(paths.sourceRoot, parent),
  );
  // Node ignores another parent URL in the hook of a `require`.
  if (Array.from(context.conditions).includes("require")) {
    const file = native(() => createRequire(importer).resolve(specifier));
    return { url: pathToFileURL(file).href, shortCircuit: true };
  }
  const parentURL = pathToFileURL(importer).href;
  return next(specifier, { ...context, parentURL });
}

/** Whether Node loads a source that a compiler normally reads. */
function loadable(file: string): boolean {
  if (/\.[jt]sx$/.test(file)) return false;
  return !/\.[cm]?ts$/.test(file) || !!process.features.typescript;
}

/** The file of a module URL without its query, or nothing for another module. */
export function nodeFile(url: string | undefined): string | undefined {
  return url?.startsWith("file:") ? fileURLToPath(url) : undefined;
}
