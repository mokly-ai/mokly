import { createRequire } from "node:module";
import type { ResolveFnOutput } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { found, packageFile, refusedPackage } from "./base-packages.js";
import type { BaseRequest } from "./base-packages.js";
import { inside, logical, sourceFile } from "./path-scope.js";
import {
  relativeName,
  relativeSource,
  scriptRequest,
} from "./postcss-relative-source.js";
import { viteMissingImport } from "./vite-lookup-paths.js";
import {
  loaderQuery,
  nodeFile,
  required,
  selectNodeFile,
  sideModule,
} from "./vite-node-files.js";

/**
 * Resolve an import of an installed package, or of a repository file that Node loads for one, to
 * the file that the base loads. `select` asks Node.
 */
export function resolveBaseFile(
  request: BaseRequest,
  select: () => ResolveFnOutput = () => selectFile(request),
): ResolveFnOutput {
  let selected: ResolveFnOutput;
  try {
    selected = select();
  } catch (error) {
    const found =
      (viteMissingImport(error) && missingPath(request)) ||
      refusedPackage(request, error);
    if (!found) throw error;
    selected = found;
  }
  return baseModule(request, selected);
}

/**
 * The file that the base loads for the one that Node selected. A package can expect the code of
 * Node for a file that the base lacks.
 */
export function baseModule(
  request: BaseRequest,
  selected: ResolveFnOutput,
): ResolveFnOutput {
  const { paths, specifier, context } = request;
  const found = packageFile(request, selected);
  try {
    return sideModule(paths, specifier, context, found);
  } catch (error) {
    const code = required(context.conditions)
      ? "MODULE_NOT_FOUND"
      : "ERR_MODULE_NOT_FOUND";
    throw Object.assign(error as Error, { code });
  }
}

function selectFile(request: BaseRequest): ResolveFnOutput {
  const { paths, specifier, context } = request;
  return selectNodeFile(paths, specifier, context, request);
}

/** The file for a path that names no file on the side where Node looks. */
function missingPath({
  paths,
  specifier,
  context,
  next,
  native,
}: BaseRequest): ResolveFnOutput | undefined {
  const importer = nodeFile(context.parentURL)!;
  const named = nodeFile(specifier) ?? specifier;
  const relative = relativeName(named);
  const resolve = (name: string, parent = context.parentURL) => {
    try {
      if (required(context.conditions)) {
        const own = nodeFile(parent)! + loaderQuery(context.parentURL);
        return found(native(() => createRequire(own).resolve(name)));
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
