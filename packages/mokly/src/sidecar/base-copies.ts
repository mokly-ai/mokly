import path from "node:path";

import type { Metafile, OnResolveArgs, PluginBuild } from "esbuild";

import { resolveRecorded } from "./missing-imports.js";
import { OutsideRootsError } from "./module-path-errors.js";
import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import { sourceDependencySync } from "./source-dependencies.js";

/** The file of this side for each module that esbuild found at another path. */
export class BaseCopies extends Map<string, string> {
  readonly #resolved = new Set<string>();
  /** Each path at which esbuild found a file, whose copy lies behind a link of this side. */
  readonly linked = new Set<string>();

  /** Keep the result of a resolve callback, which already is the file of this side. */
  resolved(file: string): string {
    this.#resolved.add(file);
    return file;
  }

  /** The file to read for a path that esbuild loads. */
  load(paths: ModulePaths, file: string): string {
    if (this.#resolved.has(file)) return file;
    const copy = baseCopy(paths, file);
    if (copy !== file) {
      this.set(file, copy);
      if (paths.location(file).name !== paths.name(copy)) this.linked.add(file);
    }
    return copy;
  }
}

type Resolved = Awaited<ReturnType<typeof resolveRecorded>>;

/**
 * The file whose bytes this side reads for a file that esbuild found. esbuild
 * finds the files of a template import, such as ``import(`./${name}.js`)``,
 * without a resolve callback, so only their load can map them.
 */
function baseCopy(paths: ModulePaths, file: string): string {
  if (inside(paths.sourceRoot, file)) return file;
  const tracked = sourceDependencySync(paths, file);
  try {
    if (paths.location(tracked ?? file).file === file) return file;
  } catch (error) {
    // The module graph rejects this file with its own message.
    if (error instanceof OutsideRootsError) return file;
    throw error;
  }
  return paths.resolveSync(file);
}

/**
 * Whether this side reads another file for a module that no import of a native
 * compile reaches. The native plan classifies each import by its specifier. A file
 * without a source counts too: the next compile reports it, if it still loads it.
 */
export function hasBaseCopy(paths: ModulePaths, { inputs }: Metafile): boolean {
  const imported = new Set(
    Object.values(inputs).flatMap(({ imports }) =>
      imports.map((edge) => edge.path),
    ),
  );
  return Object.keys(inputs).some((file) => {
    if (!path.isAbsolute(file) || imported.has(file)) return false;
    try {
      return baseCopy(paths, file) !== file;
    } catch {
      return true;
    }
  });
}

/**
 * Resolve an import of a module, and give the folder of the lookup. The path that
 * esbuild found comes first, because its folder can hold files that this side does
 * not track. A file that only this side has is beside the copy.
 */
export async function resolveBesideCopy(
  paths: ModulePaths,
  build: PluginBuild,
  { path: name, resolveDir, importer, kind }: OnResolveArgs,
  pluginData: string,
  copies: BaseCopies,
): Promise<{ resolved: Resolved; directory: string }> {
  const resolve = (directory: string) =>
    resolveRecorded(paths, build, name, {
      resolveDir: directory,
      importer,
      kind,
      pluginData,
    });
  const found = { resolved: await resolve(resolveDir), directory: resolveDir };
  const copy = copies.get(importer);
  if (!found.resolved.errors.length || !copy) return found;
  const directory = path.dirname(copy);
  const resolved = await resolve(directory);
  return resolved.errors.length ? found : { resolved, directory };
}
