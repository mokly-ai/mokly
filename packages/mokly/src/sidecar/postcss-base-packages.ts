import { createRequire } from "node:module";
import type { ResolveFnOutput, ResolveHookContext } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { errorCode } from "./importer-resolution.js";
import type { ModulePaths } from "./module-paths.js";
import { nearestPackage } from "./package-lookup.js";
import { inside, logical } from "./path-scope.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { ownLookups } from "./postcss-own-lookups.js";
import {
  basePackage,
  linkedPackage,
  otherManifest,
  workingFile,
} from "./postcss-working-files.js";
import { bareSpecifier, packageName } from "./specifier.js";
import { viteMissingImport } from "./vite-lookup-paths.js";
import {
  loadable,
  loaderQuery,
  moduleUrl,
  nodeFile,
  required,
} from "./vite-node-files.js";
import type { NodeResolve } from "./vite-node-files.js";
import { workspaceImport, workspaceRequest } from "./workspace-imports.js";

interface PackageRequest {
  paths: ModulePaths;
  specifier: string;
  context: ResolveHookContext;
  next: NodeResolve["next"];
}

/** The file of a workspace package that Node selected, through the manifest of this side. */
export function packageFile(
  request: PackageRequest,
  selected: ResolveFnOutput,
): ResolveFnOutput {
  const { paths, specifier } = request;
  const file = nodeFile(selected.url);
  const folder = file && otherManifest(paths, specifier, file);
  if (!folder) return selected;
  return select(request, folder, (error) => {
    // This names the package and what the user can do.
    workingFile(paths, specifier, file);
    throw error;
  });
}

/** The same for a request that the manifest of the working tree refuses. */
export function refusedPackage(
  request: PackageRequest,
  error: unknown,
): ResolveFnOutput | undefined {
  const { paths, specifier, context } = request;
  const { dependencyRoot, sourceRoot } = paths;
  if (
    !bareSpecifier(specifier) ||
    path.isAbsolute(specifier) ||
    !(
      viteMissingImport(error) ||
      errorCode(error) === "ERR_PACKAGE_PATH_NOT_EXPORTED"
    )
  )
    return;
  const parent = nodeFile(context.parentURL)!;
  const importer =
    dependencyRoot && inside(sourceRoot, parent)
      ? path.join(dependencyRoot, logical(sourceRoot, parent))
      : parent;
  const linked = linkedPackage(importer, packageName(specifier));
  const folder = linked && basePackage(paths, linked);
  return folder
    ? select(request, folder, () => {
        throw error;
      })
    : undefined;
}

/** Ask Node inside the package of this side. A missing build gives its source. */
function select(
  { paths, specifier, context, next }: PackageRequest,
  root: string,
  missing: (error: unknown) => never,
): ResolveFnOutput {
  const { manifest } = nearestPackage(new PhysicalInputs(), root)!;
  const pkg = {
    root,
    installation: root,
    name: String(manifest.values("name")[0]),
    manifest,
    subpath: "." + specifier.slice(packageName(specifier).length),
    retry: true,
    lookups: [],
  };
  const name = workspaceRequest(pkg);
  const importer = path.join(root, "package.json");
  try {
    // Node gives the main file of a folder only to a `require`.
    if (required(context.conditions) || name === root) {
      const parent = importer + loaderQuery(context.parentURL);
      return found(ownLookups.run(() => createRequire(parent).resolve(name)));
    }
    return next(path.isAbsolute(name) ? pathToFileURL(name).href : name, {
      ...context,
      parentURL: pathToFileURL(importer).href,
    });
  } catch (error) {
    if (!viteMissingImport(error)) throw error;
    const source = workspaceImport(paths, pkg, specifier, {
      mainFields: ["main"],
      conditions: new Set(context.conditions),
    });
    return source && loadable(source.file)
      ? found(source.file)
      : missing(error);
  }
}

/** The answer of a hook for a file name that Node gives. */
export function found(file: string): ResolveFnOutput {
  return { url: moduleUrl(file), shortCircuit: true };
}
