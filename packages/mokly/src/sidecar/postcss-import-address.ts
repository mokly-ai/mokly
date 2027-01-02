import { existsSync, realpathSync, statSync } from "node:fs";
import nodeModule, { createRequire, isBuiltin } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { errorCode } from "./importer-resolution.js";
import type { ModulePaths } from "./module-paths.js";
import { packageExportTarget, usedExports } from "./package-export-target.js";
import { packageImport } from "./package-import-target.js";
import { nearestPackage, packageDirectories } from "./package-lookup.js";
import { inside, logical, sourceFile } from "./path-scope.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { recordModulePath } from "./postcss-evidence.js";
import { importConditions } from "./postcss-path-hooks.js";
import { bareSpecifier, packageName } from "./specifier.js";
import { viteConfigSpecifier } from "./vite-config-specifier.js";
import { workspaceImport, workspacePackage } from "./workspace-imports.js";

const MANIFEST = "package.json";

interface PackageRequest {
  name: string;
  /** The folder in which the lookup starts. */
  directory: string;
}

/**
 * The address that `import.meta.resolve` of Node gives in `file`, on the side of `sources`. Node
 * reads `parent` only with `--experimental-import-meta-resolve`.
 */
export function importAddress(
  sources: ModulePaths,
  value: unknown,
  file: string,
  parent?: unknown,
): string {
  const name = `${value as string}`;
  if (parent !== undefined && readsParent()) {
    // Node refuses an importer that is neither a text nor a URL.
    import.meta.resolve("node:fs", parent as string);
    const url = `${parent as string}`;
    try {
      file = fileURLToPath(url);
    } catch {
      return import.meta.resolve(name, url);
    }
  }
  const address = sideAddress(sources, name, file);
  if (existing(address)) recordModulePath(address);
  return address;
}

function readsParent(): boolean {
  return import.meta.resolve("./a", "file:///b/") === "file:///b/a";
}

function sideAddress(sources: ModulePaths, name: string, file: string): string {
  let address: string | undefined;
  let failure: unknown;
  try {
    address = nodeAddress(sources, name, file);
  } catch (error) {
    failure = error;
  }
  if (address && addressFile(address) === undefined) return address;
  const request = packageRequest(name, path.dirname(file));
  if (!request) {
    if (address === undefined) throw failure;
    return address;
  }
  failure ??= notFound(name, file);
  const { located, own } = packageLocation(sources, request);
  if (own && address) return builtAddress(sources, request, located, address);
  if (!located || (own && errorCode(failure) !== "ERR_MODULE_NOT_FOUND"))
    throw failure;
  try {
    address = packageAddress(sources, request, located);
  } catch (error) {
    throw own ? failure : error;
  }
  address = builtAddress(sources, request, located, address);
  if (address === undefined) throw failure;
  return address;
}

/**
 * Ask Node, with the module itself as the importer. `observeModulePaths` reads the importer. A file
 * of the working tree has the same path on this side, also when this side lacks it.
 */
function nodeAddress(sources: ModulePaths, name: string, file: string): string {
  if (typeof nodeModule.registerHooks === "function")
    return mappedAddress(
      sources,
      import.meta.resolve(
        viteConfigSpecifier(name, pathToFileURL(file).href, true),
      ),
    );
  if (isBuiltin(name) || URL.canParse(name))
    return mappedAddress(sources, import.meta.resolve(name));
  throw new Error(
    "import.meta.resolve of a PostCSS module needs Node.js 22.15 or later",
  );
}

/** The package that a name asks for, also through a `#` name of the nearest manifest. */
function packageRequest(
  name: string,
  directory: string,
): PackageRequest | undefined {
  if (bareSpecifier(name)) return { name, directory };
  if (!name.startsWith("#")) return;
  const own = nearestPackage(new PhysicalInputs(), directory);
  const target = own && packageImport(own.manifest, name, importConditions());
  return target && bareSpecifier(target)
    ? { name: target, directory: own.directory }
    : undefined;
}

/**
 * The folder of a package, and whether Node finds the package from the module itself. The
 * installation of a base is beside the files of the working tree, where Node does not look.
 */
function packageLocation(
  sources: ModulePaths,
  { name, directory }: PackageRequest,
): { located: string | undefined; own: boolean } {
  const { dependencyRoot, sourceRoot } = sources;
  const self = nearestPackage(new PhysicalInputs(), directory);
  if (
    self?.manifest.values("name")[0] === packageName(name) &&
    usedExports(self.manifest) !== undefined
  )
    return { located: self.directory, own: true };
  const installation =
    dependencyRoot !== undefined && sources.repositoryOwned(directory)
      ? path.resolve(dependencyRoot, logical(sourceRoot, directory))
      : directory;
  const installed = (file: string) =>
    statSync(file, { throwIfNoEntry: false })?.isDirectory();
  const local = [...packageDirectories(sources, name, directory)].find(
    (file) => inside(sourceRoot, file) && installed(file),
  );
  return {
    located:
      local ??
      [...packageDirectories(sources, name, installation)].find(installed),
    own: local !== undefined || installation === directory,
  };
}

/** The address of a package that Node does not find from the module itself. */
function packageAddress(
  sources: ModulePaths,
  { name }: PackageRequest,
  located: string,
): string | undefined {
  const installation = realPath(located);
  const root = sideFile(sources, installation);
  if (!sources.repositoryOwned(root))
    return nodeAddress(
      sources,
      name,
      path.join(packageRoot(name, located), MANIFEST),
    );
  // Ask Node inside the workspace package, so that the manifest of this side counts.
  const own = nearestPackage(new PhysicalInputs(), root);
  if (own?.directory !== root) return;
  const { manifest } = own;
  const importer = path.join(root, MANIFEST);
  const subpath = "." + name.slice(packageName(name).length);
  const exports = usedExports(manifest);
  if (exports !== undefined) {
    const [ownName] = manifest.values("name");
    if (typeof ownName === "string")
      return nodeAddress(sources, ownName + subpath.slice(1), importer);
    const target = packageExportTarget(
      root,
      exports,
      subpath,
      importConditions(),
    );
    return target && mappedAddress(sources, pathToFileURL(target).href);
  }
  if (subpath !== ".") return nodeAddress(sources, subpath, importer);
  try {
    const main = createRequire(importer).resolve(root);
    return mappedAddress(sources, pathToFileURL(main).href);
  } catch {
    return undefined;
  }
}

/** A workspace package without its build gives the source of the build. */
function builtAddress<T extends string | undefined>(
  sources: ModulePaths,
  request: PackageRequest,
  located: string | undefined,
  address: T,
): string | T {
  const { name, directory } = request;
  const pkg =
    located &&
    workspacePackage(sources, name, directory, [packageRoot(name, located)]);
  const selected = address && existing(address);
  if (selected) {
    sources.observe(selected);
    sources.dependencyUsage.resolvedSync(name, directory, selected);
    return address;
  }
  const source =
    pkg &&
    workspaceImport(sources, pkg, name, {
      mainFields: ["main"],
      conditions: importConditions(),
    });
  if (!source) return address;
  const url = pathToFileURL(source.file);
  return address ? withSuffix(url, address) : url.href;
}

/** The `node_modules` folder of a package folder. */
function packageRoot(name: string, located: string): string {
  return path.resolve(
    located,
    packageName(name).includes("/") ? "../.." : "..",
  );
}

function mappedAddress(sources: ModulePaths, address: string): string {
  const file = addressFile(address);
  if (file === undefined) return address;
  const side = sideFile(sources, file);
  return side === file ? address : withSuffix(pathToFileURL(side), address);
}

/** The file of this side for a file that Node found. */
export function sideFile(sources: ModulePaths, file: string): string {
  const real = realPath(file);
  const { dependencyRoots, repositoryRoots, sourceRoot } = sources;
  if (
    inside(sourceRoot, real) ||
    dependencyRoots.some((root) => inside(root, real))
  )
    return file;
  const repository = repositoryRoots.find((root) => sourceFile(root, real));
  return repository === undefined
    ? file
    : realPath(path.join(sourceRoot, logical(repository, real)));
}

/** Keep the query, the fragment and the last slash, which a path does not hold. */
function withSuffix(url: URL, address: string): string {
  const { hash, pathname, search } = new URL(address);
  if (pathname.endsWith("/") && !url.pathname.endsWith("/"))
    url.pathname += "/";
  Object.assign(url, { hash, search });
  return url.href;
}

function addressFile(address: string): string | undefined {
  return address.startsWith("file:") ? fileURLToPath(address) : undefined;
}

/** The file of an address, when it exists. */
function existing(address: string): string | undefined {
  const file = addressFile(address);
  return file !== undefined && existsSync(file) ? file : undefined;
}

/** The real path of a file, or of its nearest folder when the file does not exist. */
function realPath(file: string): string {
  const directory = path.dirname(file);
  return existsSync(file) || directory === file
    ? realpathSync.native(file)
    : path.join(realPath(directory), path.basename(file));
}

function notFound(name: string, importer: string): Error {
  return Object.assign(
    new Error(
      `Cannot find package '${packageName(name)}' imported from ${importer}`,
    ),
    { code: "ERR_MODULE_NOT_FOUND" },
  );
}
