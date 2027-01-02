import { existsSync, realpathSync } from "node:fs";
import nodeModule, { createRequire, isBuiltin } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { errorCode, resolveRequire } from "./importer-resolution.js";
import type { ModulePaths } from "./module-paths.js";
import { importerDirectory } from "./package-directory.js";
import { packageImport } from "./package-import-target.js";
import { nearestPackage } from "./package-lookup.js";
import { inside } from "./path-scope.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { recordModulePath } from "./postcss-evidence.js";
import { bareSpecifier } from "./specifier.js";
import { viteConfigSpecifier } from "./vite-config-specifier.js";

const MANIFEST = "package.json";
const conditions = new Set(["node", "import", "module-sync", "node-addons"]);

interface PackageRequest {
  name: string;
  /** The folder in which the lookup starts. */
  directory: string;
}

/** The address that `import.meta.resolve` of Node gives in `file`, on the side of `sources`. */
export function importAddress(
  sources: ModulePaths,
  value: unknown,
  file: string,
): string {
  const name = `${value as string}`;
  const address = sideAddress(sources, name, file);
  const selected = addressFile(address);
  if (selected && existsSync(selected)) recordModulePath(address);
  return address;
}

function sideAddress(sources: ModulePaths, name: string, file: string): string {
  let address;
  let failure: unknown;
  try {
    address = nodeAddress(name, file);
  } catch (error) {
    failure = error;
  }
  const selected = address && addressFile(address);
  if (address && !selected) return address;
  const request = packageRequest(name, path.dirname(file));
  const found =
    selected && existsSync(selected) && inside(sources.sourceRoot, selected);
  if (address && found) {
    if (request) recordPackage(sources, request, sources.observe(selected));
    return address;
  }
  if (request) {
    const directory = importerDirectory(
      sources,
      request.name,
      request.directory,
    );
    const packaged = packageAddress(sources, request, directory);
    if (packaged) return packaged;
    // The installation of a base is beside the files of the working tree.
    if (directory !== request.directory)
      try {
        const selected = nodeAddress(
          request.name,
          path.join(directory, MANIFEST),
        );
        if (hasPackage(sources, selected)) address = selected;
      } catch (error) {
        if (errorCode(error) !== "ERR_MODULE_NOT_FOUND") failure = error;
      }
  }
  if (address === undefined) throw failure;
  return mappedAddress(sources, address);
}

/** Ask Node, with the module itself as the importer. `observeModulePaths` reads the importer. */
function nodeAddress(name: string, file: string): string {
  if (typeof nodeModule.registerHooks === "function")
    return import.meta.resolve(
      viteConfigSpecifier(name, pathToFileURL(file).href, true),
    );
  if (isBuiltin(name) || URL.canParse(name)) return import.meta.resolve(name);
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
  const target = own && packageImport(own.manifest, name, conditions);
  return target && bareSpecifier(target)
    ? { name: target, directory: own.directory }
    : undefined;
}

/** Use the package lookup of a `require` of this side, with the import conditions of Node. */
function packageAddress(
  sources: ModulePaths,
  request: PackageRequest,
  directory: string,
): string | undefined {
  const { name } = request;
  let suffix = "";
  const resolver = (importer: string) => {
    const native = createRequire(importer);
    const resolve = (name: string) => {
      if (path.isAbsolute(name)) return native.resolve(name);
      const address = new URL(nodeAddress(name, importer));
      suffix = address.search + address.hash;
      const file = addressFile(address.href);
      if (file && existsSync(file)) return file;
      throw Object.assign(new Error(`no module ${name}`), {
        code: "MODULE_NOT_FOUND",
      });
    };
    return Object.assign((name: string): unknown => native(name), native, {
      resolve: Object.assign(resolve, { paths: native.resolve.paths }),
    });
  };
  try {
    const { file } = resolveRequire(
      sources,
      name,
      directory,
      resolver(path.join(directory, MANIFEST)),
      {
        packageResolvers: sources.dependencyRoots.map((root) =>
          resolver(path.join(path.dirname(root), MANIFEST)),
        ),
        resolver,
        conditions,
      },
    );
    recordPackage(sources, request, file);
    return pathToFileURL(file).href + suffix;
  } catch {
    return undefined;
  }
}

function recordPackage(
  sources: ModulePaths,
  { name, directory }: PackageRequest,
  file: string,
): void {
  sources.dependencyUsage.resolvedSync(name, directory, file);
}

/** Whether this side has the package of an address in the working tree. */
function hasPackage(sources: ModulePaths, address: string): boolean {
  const file = addressFile(address);
  const own =
    file && nearestPackage(new PhysicalInputs(), path.dirname(realPath(file)));
  return (
    !own || existsSync(sideFile(sources, path.join(own.directory, MANIFEST)))
  );
}

function mappedAddress(sources: ModulePaths, address: string): string {
  const file = addressFile(address);
  const mapped = file && sideFile(sources, file);
  if (!mapped || mapped === file) return address;
  const url = pathToFileURL(mapped);
  ({ search: url.search, hash: url.hash } = new URL(address));
  return url.href;
}

/** A file of the working tree has the same path on this side, also when this side lacks it. */
function sideFile(sources: ModulePaths, file: string): string {
  try {
    const location = sources.location(realPath(file));
    return location.mapped ? realPath(location.file) : file;
  } catch {
    // A file outside the repository has no other path.
    return file;
  }
}

function addressFile(address: string): string | undefined {
  return address.startsWith("file:") ? fileURLToPath(address) : undefined;
}

/** The real path of a file, or of its nearest folder when the file does not exist. */
function realPath(file: string): string {
  const directory = path.dirname(file);
  return existsSync(file) || directory === file
    ? realpathSync.native(file)
    : path.join(realPath(directory), path.basename(file));
}
