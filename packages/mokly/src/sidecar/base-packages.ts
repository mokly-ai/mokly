import { createRequire } from "node:module";
import type { ResolveFnOutput, ResolveHookContext } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { errorCode } from "./importer-resolution.js";
import type { ModulePaths } from "./module-paths.js";
import { packageImport } from "./package-import-target.js";
import { nearestPackage } from "./package-lookup.js";
import { inside, logical } from "./path-scope.js";
import { PhysicalInputs } from "./physical-inputs.js";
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
import { replaceFile, workingFile } from "./working-tree-files.js";
import {
  basePackage,
  linkedPackage,
  otherManifest,
} from "./working-tree-packages.js";
import { workspaceImport, workspaceRequest } from "./workspace-imports.js";

/** An import that Node makes on a base. */
export interface BaseRequest extends NodeResolve {
  paths: ModulePaths;
  specifier: string;
  context: ResolveHookContext;
}

/** The request with the package name that a `#` name of the importer stands for. */
export function namedRequest(request: BaseRequest): BaseRequest {
  const { specifier, context } = request;
  const importer = nodeFile(context.parentURL);
  if (!specifier.startsWith("#") || importer === undefined) return request;
  const own = nearestPackage(new PhysicalInputs(), path.dirname(importer));
  const conditions = new Set(context.conditions);
  const name = own && packageImport(own.manifest, specifier, conditions);
  return name && bareSpecifier(name) && !path.isAbsolute(name)
    ? { ...request, specifier: name }
    : request;
}

/** Give the error of `run` the code of Node for a missing module. */
export function missingModule<T>(
  { conditions }: ResolveHookContext,
  run: () => T,
): T {
  try {
    return run();
  } catch (error) {
    const code = required(conditions)
      ? "MODULE_NOT_FOUND"
      : "ERR_MODULE_NOT_FOUND";
    throw Object.assign(error as Error, { code });
  }
}

/** The file of a workspace package that Node selected, through the manifest of this side. */
export function packageFile(
  request: BaseRequest,
  selected: ResolveFnOutput,
): ResolveFnOutput {
  const { paths, specifier, context } = request;
  const file = nodeFile(selected.url);
  if (file === undefined) return selected;
  const asked = {
    specifier,
    file,
    importer: nodeFile(context.parentURL) ?? "",
  };
  const folder = otherManifest(paths, asked);
  if (!folder) return selected;
  const result = select(request, folder, (error) => {
    // This names the package and what the user can do.
    missingModule(context, () => workingFile(paths, asked));
    throw error;
  });
  if (result.url !== selected.url) replaceFile(paths, asked);
  return result;
}

/** The same for a request that the manifest of the working tree refuses. */
export function refusedPackage(
  request: BaseRequest,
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
  { paths, specifier, context, next, native }: BaseRequest,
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
      return found(native(() => createRequire(parent).resolve(name)));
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
