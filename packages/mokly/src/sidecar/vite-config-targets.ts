import { createRequire } from "node:module";
import type {
  ResolveFnOutput,
  ResolveHookContext,
  ResolveHookSync,
} from "node:module";
import { fileURLToPath } from "node:url";

import { withoutSuffix } from "./specifier.js";
import { viteMissingImport } from "./vite-lookup-paths.js";
import { loaderQuery, moduleUrl, nameQuery } from "./vite-node-files.js";
import { requiredFile, searchRequire } from "./vite-require-search.js";
import type { FindRequired } from "./vite-require-search.js";
import type { ViteLookup } from "./vite-resolution.js";

/** An import of a package by a module of a setup, at the address `context.parentURL`. */
interface PackageImport {
  specifier: string;
  context: ResolveHookContext;
  next: Parameters<ResolveHookSync>[2];
  /** The query of `tsx` with which the importer asks. */
  query: string;
}

/**
 * Select the package for an import of a setup. Each hook of the project that is older than the one
 * of Mokly gets the request first, and its answer counts. The lookup of Mokly finds the packages of
 * the installation and of the package roots.
 */
export function configTarget(
  lookup: ViteLookup,
  request: PackageImport,
): ResolveFnOutput {
  const { specifier, context, next } = request;
  // The query of `tsx` is no part of a package name.
  const source = withoutSuffix(specifier, nameQuery(specifier));
  let answer: ResolveFnOutput | undefined;
  const url = lookup.nodeTarget(source, () => {
    if (Array.from(context.conditions).includes("require"))
      return requireTarget(lookup, request);
    return lookup.syncTarget(
      source,
      fileURLToPath(context.parentURL!),
      (_, parentURL) =>
        (answer = next(specifier, { ...context, parentURL })).url,
    );
  });
  // A hook can also give the format.
  return answer?.url === url
    ? { ...answer, shortCircuit: true }
    : { url, shortCircuit: true };
}

/** Node ignores another importer that a hook gives for a `require`. */
function requireTarget(
  lookup: ViteLookup,
  { specifier, context, next, query }: PackageImport,
): string {
  const importer = fileURLToPath(context.parentURL!);
  const search = (request: string, find: FindRequired) => {
    let name = "";
    lookup.syncTarget(
      withoutSuffix(request, nameQuery(request)),
      importer,
      (_, parentURL) =>
        moduleUrl((name = find(request, fileURLToPath(parentURL) + query))),
    );
    return name;
  };
  // `tsx` answers a module with its query in another way, so it gets only the lookups of Mokly.
  if (query || loaderQuery(context.parentURL))
    return moduleUrl(
      search(specifier, (request, importer) =>
        createRequire(importer).resolve(request),
      ),
    );
  try {
    return searchRequire(search, () => next(specifier, context)).url;
  } catch (error) {
    // A hook of the project can fail for a package that Node finds.
    if (!viteMissingImport(error)) throw error;
    try {
      return moduleUrl(
        search(specifier, (request, importer) =>
          requiredFile(request, importer, context.conditions),
        ),
      );
    } catch {
      throw error;
    }
  }
}
