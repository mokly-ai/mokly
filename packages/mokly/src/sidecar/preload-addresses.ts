/**
 * Find the modules that `NODE_OPTIONS` names for a process of a base. Node looks them up from the
 * folder in which the process starts, and the base sources have no installed packages.
 */
import { realpathSync, statSync } from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { Preload } from "../generated/sidecar/Preload.js";
import type { PreloadAnswers } from "../generated/sidecar/PreloadAnswers.js";
import type { PreloadRequest } from "../generated/sidecar/PreloadRequest.js";

import { uncommittable } from "./ignored-files.js";

/** What the core needs to know about the modules, in their order. */
export function preloadAnswers(request: PreloadRequest): PreloadAnswers {
  // On Windows, the core can name a network folder in another form than Node.
  const base = realpathSync.native(request.base);
  const installation = realpathSync.native(request.installation);
  const modules = request.preloads.map((preload) => {
    const answer = sideModule(base, installation, preload);
    const { address = null, absent = false, file = null } = answer;
    return { address, absent, file };
  });
  const files = modules.flatMap(({ file }) => file ?? []);
  const side: PreloadSide = { base, installation, files };
  const text = sideMark + encodeURIComponent(JSON.stringify(side));
  const program = (name: string) => new URL(name, import.meta.url);
  const options = [
    `--require=${fileURLToPath(program("./base-preload.cjs"))}`,
    `--disable-warning=${text}`,
  ];
  if (request.preloads.some(({ kind }) => kind === "loader")) {
    const loader = program("./base-preload-loader.js");
    loader.search = text;
    options.push(`--loader=${loader.href}`);
  }
  return { modules, options };
}

/**
 * The start of the value of `--disable-warning` that holds a side. No warning has such a name, so
 * Node does nothing with it. Code that gives a process only `NODE_OPTIONS` also gives it the side.
 */
export const sideMark = "mokly-base:";

/** What `base-preload.ts` and `base-preload-loader.ts` need to know about a base process. */
export interface PreloadSide {
  base: string;
  installation: string;
  /** The files that `NODE_OPTIONS` names. */
  files: string[];
}

interface SideModule {
  /** The address, when the name alone is not enough. */
  address?: string;
  /** Whether the commit of the side lacks the file, so that the side has no such module. */
  absent?: boolean;
  /** The file, when it is one of the repository. */
  file?: string;
}

function sideModule(
  base: string,
  installation: string,
  preload: Preload,
): SideModule {
  if (isBuiltin(preload.name)) return {};
  const named = sideName(base, installation, preload.name);
  const linked = named && found({ ...preload, name: named }, base);
  if (linked && authored(base, linked.file))
    return { address: linked.address, file: linked.file };
  const own = found(preload, base);
  if (own && relativePath(base, own.file) !== undefined)
    return authored(base, own.file) ? { file: own.file } : {};
  const installed = found(preload, installation);
  if (!installed) return {};
  const fixed = absolute(preload.name) ? {} : { address: installed.address };
  if (!authored(installation, installed.file)) return fixed;
  const file = baseFile(installation, base, installed.file);
  if (!isFile(file))
    return uncommittable(installation, installed.file)
      ? { ...fixed, file: installed.file }
      : { absent: true };
  if (preload.kind === "require") return { address: file, file };
  // Node loads a file again for each query of its address.
  const url = pathToFileURL(file);
  ({ search: url.search, hash: url.hash } = new URL(installed.address));
  return { address: url.href, file };
}

/** The same absolute name on the base, where a link can lead to another file. */
function sideName(
  base: string,
  installation: string,
  name: string,
): string | undefined {
  if (path.isAbsolute(name)) {
    const own = relativePath(installation, name);
    return own === undefined ? undefined : path.join(base, own);
  }
  if (!name.startsWith("file:")) return undefined;
  const url = new URL(name);
  const file = sideName(base, installation, fileURLToPath(url));
  if (file === undefined) return undefined;
  const { href } = pathToFileURL(file);
  return href + url.search + url.hash;
}

/** A path or an address that gives the same file from each folder. */
const absolute = (name: string) =>
  path.isAbsolute(name) || /^[a-z][a-z\d+.-]+:/i.test(name);

/**
 * Whether a file is one that the repository can hold, and not one of an installed package or the
 * map of the packages that Yarn writes.
 */
function authored(root: string, file: string): boolean {
  const own = relativePath(root, file)?.split(path.sep);
  return (
    !!own && !own.includes("node_modules") && !own.at(-1)!.startsWith(".pnp.")
  );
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

export function isFile(file: string): boolean {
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
