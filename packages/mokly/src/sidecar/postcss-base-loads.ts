import fs from "node:fs";
import nodeModule, { createRequire } from "node:module";
import type {
  ResolveFnOutput,
  ResolveHookContext,
  ResolveHookSync,
} from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { answerResolve, registerSideHooks } from "./base-resolve-hooks.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, logical, sourceFile } from "./path-scope.js";
import { found, packageFile, refusedPackage } from "./postcss-base-packages.js";
import { hasAsynchronousLoader } from "./postcss-evidence.js";
import { mixedLoadHooksSupported } from "./postcss-loader-options.js";
import { ownLookups } from "./postcss-own-lookups.js";
import { markSyncReader, nativeSyncReaders } from "./postcss-read-position.js";
import { relativeSource, scriptRequest } from "./postcss-relative-source.js";
import { unchangedBuild, workingFile } from "./postcss-working-files.js";
import { resolvePaths } from "./resolve-paths.js";
import { viteMissingImport } from "./vite-lookup-paths.js";
import {
  loaderQuery,
  nativeRequire,
  nodeFile,
  required,
  selectNodeFile,
  sideModule,
} from "./vite-node-files.js";
import { observeWrittenFiles } from "./vite-written-files.js";

type NextResolve = Parameters<ResolveHookSync>[2];

const runtime = fileURLToPath(new URL("../..", import.meta.url));

/**
 * Give a base its own repository files when Node loads them for a PostCSS module. The process
 * serves one side for its whole life.
 */
export function mapBaseLoads(paths: ModulePaths): void {
  const native = nativeSyncReaders();
  observeWrittenFiles({ states: false });
  if (native) markSyncReader(fs.openSync);
  registerSideHooks(() => (ownLookups.active ? undefined : { base: paths }), {
    decides: true,
    resolve(specifier, context, nextResolve) {
      const parent = nodeFile(context.parentURL);
      if (ownLookups.active || parent === undefined || inside(runtime, parent))
        return nextResolve(specifier, context);
      const found =
        resolvePaths(specifier, context, nextResolve, (found) => found) ??
        selected(paths, specifier, context, nextResolve);
      return baseFile(paths, specifier, context, nextResolve, found);
    },
  });
  answerResolve();
  keepRequire();
}

/**
 * Give an imported CommonJS module the `require` that runs the hooks. A later release does so
 * itself, and an earlier one cannot run a load hook beside an asynchronous loader of the project.
 */
function keepRequire(): void {
  if (mixedLoadHooksSupported || hasAsynchronousLoader()) return;
  const hooks = nodeModule.registerHooks({
    load: (url, context, nextLoad) =>
      nativeRequire(url, context, nextLoad(url, context)),
  });
  const { register } = nodeModule;
  nodeModule.register = (...args: unknown[]) => {
    hooks.deregister();
    return Reflect.apply(register, nodeModule, args);
  };
  nodeModule.syncBuiltinESMExports();
}

function selected(
  paths: ModulePaths,
  specifier: string,
  context: ResolveHookContext,
  next: NextResolve,
): ResolveFnOutput {
  try {
    return selectNodeFile(paths, specifier, context, {
      next,
      native: (run) => ownLookups.run(run),
    });
  } catch (error) {
    const found =
      (viteMissingImport(error) &&
        missingPath(paths, specifier, context, next)) ||
      refusedPackage({ paths, specifier, context, next }, error);
    if (!found) throw error;
    return found;
  }
}

/** The file for a path that names no file on the side where Node looks. */
function missingPath(
  paths: ModulePaths,
  specifier: string,
  context: ResolveHookContext,
  next: NextResolve,
): ResolveFnOutput | undefined {
  const importer = nodeFile(context.parentURL)!;
  const named = nodeFile(specifier) ?? specifier;
  const relative = /^\.\.?(?:\/|$)/.test(named);
  const resolve = (name: string, parent = context.parentURL) => {
    try {
      if (required(context.conditions)) {
        const own = nodeFile(parent)! + loaderQuery(context.parentURL);
        return found(ownLookups.run(() => createRequire(own).resolve(name)));
      }
      const url = path.isAbsolute(name) ? pathToFileURL(name) : undefined;
      if (url && specifier.startsWith("file:"))
        ({ search: url.search, hash: url.hash } = new URL(specifier));
      return next(url?.href ?? specifier, { ...context, parentURL: parent });
    } catch (error) {
      if (!viteMissingImport(error)) throw error;
      return undefined;
    }
  };
  if (!inside(paths.sourceRoot, relative ? importer : named)) {
    // An installed package can name a file that only the base has.
    const file = relative ? path.resolve(path.dirname(importer), named) : named;
    const root =
      path.isAbsolute(file) &&
      paths.repositoryRoots.find((root) => sourceFile(root, file));
    return root
      ? resolve(path.join(paths.sourceRoot, logical(root, file)))
      : undefined;
  }
  // A TypeScript source names the JavaScript file that the compiler writes beside it.
  if (/\.[cm]?ts$/.test(importer) && scriptRequest(named)) {
    const source = relativeSource(paths, named, [path.dirname(importer)], []);
    if (source) return found(source.file);
  }
  for (const root of paths.repositoryRoots) {
    if (root === paths.sourceRoot) continue;
    const working = (file: string) =>
      inside(paths.sourceRoot, file)
        ? path.join(root, logical(paths.sourceRoot, file))
        : file;
    const file = resolve(
      relative ? named : working(named),
      pathToFileURL(working(importer) + loaderQuery(context.parentURL)).href,
    );
    if (file) return file;
  }
}

/** The file of this side. A package can expect the code of Node for a file that the base lacks. */
function baseFile(
  paths: ModulePaths,
  specifier: string,
  context: ResolveHookContext,
  next: NextResolve,
  result: ResolveFnOutput,
): ResolveFnOutput {
  const found = packageFile({ paths, specifier, context, next }, result);
  const file = nodeFile(found.url);
  const parent = nodeFile(context.parentURL)!;
  try {
    if (file && unchangedBuild(paths, specifier, file, parent)) return found;
    try {
      return sideModule(paths, specifier, context, found);
    } catch (error) {
      if (workingFile(paths, specifier, file!)) return found;
      throw error;
    }
  } catch (error) {
    const code = required(context.conditions)
      ? "MODULE_NOT_FOUND"
      : "ERR_MODULE_NOT_FOUND";
    throw Object.assign(error as Error, { code });
  }
}
