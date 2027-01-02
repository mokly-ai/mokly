import fs from "node:fs";
import { createRequire } from "node:module";
import type {
  ResolveFnOutput,
  ResolveHookContext,
  ResolveHookSync,
} from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { answerResolve, registerSideHooks } from "./base-resolve-hooks.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import { ownLookups } from "./postcss-own-lookups.js";
import { markSyncReader, nativeSyncReaders } from "./postcss-read-position.js";
import { relativeSource, scriptRequest } from "./postcss-relative-source.js";
import { unchangedBuild, workingFile } from "./postcss-working-files.js";
import { resolvePaths } from "./resolve-paths.js";
import { viteMissingImport } from "./vite-lookup-paths.js";
import {
  loaderQuery,
  moduleUrl,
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
  observeWrittenFiles();
  if (native) markSyncReader(fs.openSync);
  registerSideHooks(() => (ownLookups.active ? undefined : { base: paths }), {
    resolve(specifier, context, nextResolve) {
      const parent = nodeFile(context.parentURL);
      if (ownLookups.active || parent === undefined || inside(runtime, parent))
        return nextResolve(specifier, context);
      const found =
        resolvePaths(specifier, context, nextResolve, (found) => found) ??
        selected(paths, specifier, context, nextResolve);
      return baseFile(paths, specifier, context, found);
    },
    load: (url, context, nextLoad) =>
      nativeRequire(url, context, nextLoad(url, context)),
  });
  answerResolve();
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
      viteMissingImport(error) && missingPath(paths, specifier, context, next);
    if (!found) throw error;
    return found;
  }
}

/** The file for a path of the base sources that names no file there. */
function missingPath(
  paths: ModulePaths,
  specifier: string,
  context: ResolveHookContext,
  next: NextResolve,
): ResolveFnOutput | undefined {
  const importer = nodeFile(context.parentURL)!;
  const named = nodeFile(specifier) ?? specifier;
  const relative = /^\.\.?(?:\/|$)/.test(named);
  if (!inside(paths.sourceRoot, relative ? importer : named)) return;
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
    const parent = working(importer) + loaderQuery(context.parentURL);
    const name = relative ? named : working(named);
    try {
      if (required(context.conditions))
        return found(ownLookups.run(() => createRequire(parent).resolve(name)));
      const parentURL = pathToFileURL(parent).href;
      const request = relative ? specifier : pathToFileURL(name).href;
      return next(request, { ...context, parentURL });
    } catch (error) {
      if (!viteMissingImport(error)) throw error;
    }
  }
}

function found(file: string): ResolveFnOutput {
  return { url: moduleUrl(file), shortCircuit: true };
}

/** The file of this side. A package can expect the code of Node for a file that the base lacks. */
function baseFile(
  paths: ModulePaths,
  specifier: string,
  context: ResolveHookContext,
  found: ResolveFnOutput,
): ResolveFnOutput {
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
