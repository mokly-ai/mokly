/**
 * Find the modules that `NODE_OPTIONS` names for a process of a base. Node looks them up from the
 * folder in which the process starts, and the base sources have no installed packages.
 */
import { realpathSync, statSync } from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { Preload } from "../generated/sidecar/Preload.js";
import type { PreloadRequest } from "../generated/sidecar/PreloadRequest.js";

/** The address for each module, or `null` when the base process gets the name as it is. */
export function preloadAddresses(request: PreloadRequest): (string | null)[] {
  // On Windows, the core can name a network folder in another form than Node.
  const base = realpathSync.native(request.base);
  const installation = realpathSync.native(request.installation);
  return request.preloads.map(
    (preload) => address(base, installation, preload) ?? null,
  );
}

function address(
  base: string,
  installation: string,
  preload: Preload,
): string | undefined {
  if (isBuiltin(preload.name)) return;
  const own = found(preload, base);
  if (own && relativePath(base, own.file) !== undefined) return;
  const installed = found(preload, installation);
  if (!installed) return;
  const file = baseFile(installation, base, installed.file);
  if (file === installed.file) return installed.address;
  if (!isFile(file)) return;
  if (preload.kind === "require") return file;
  // Node loads a file again for each query of its address.
  const url = pathToFileURL(file);
  ({ search: url.search, hash: url.hash } = new URL(installed.address));
  return url.href;
}

/** What Node finds for a name from a folder: its own answer, and the real file. */
function found(
  { kind, name }: Preload,
  folder: string,
): { address: string; file: string } | undefined {
  const importer = path.join(folder, "preload.js");
  try {
    const address =
      kind === "require"
        ? createRequire(importer).resolve(name)
        : import.meta.resolve(name, pathToFileURL(importer).href);
    const file = realpathSync.native(
      kind === "require" ? address : fileURLToPath(address),
    );
    // An `import` can give the address of a folder, which Node then refuses to load.
    return isFile(file) ? { address, file } : undefined;
  } catch {
    return undefined;
  }
}

function isFile(file: string): boolean {
  return !!statSync(file, { throwIfNoEntry: false })?.isFile();
}

/**
 * A file of the repository belongs to a commit, so a base process loads the file of the base. A file
 * of a package, and a file outside the repository, are the same on both sides.
 */
export function baseFile(
  installation: string,
  base: string,
  file: string,
  paths: typeof path = path,
): string {
  const own = relativePath(installation, file, paths);
  return own === undefined || own.split(paths.sep).includes("node_modules")
    ? file
    : paths.join(base, own);
}

/** The path of a file below a folder. */
function relativePath(
  folder: string,
  file: string,
  paths: typeof path = path,
): string | undefined {
  const relative = paths.relative(folder, file);
  return relative.split(paths.sep)[0] === ".." || paths.isAbsolute(relative)
    ? undefined
    : relative;
}
