import fs from "node:fs";
import { SourceMap } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { isRecord } from "./load-storybook-main.js";
import { viteFile } from "./vite-urls.js";

/**
 * The file in the `id` of an error, or else in its `loc`, as Vite's own errors
 * give it. A relative `loc` names a file under `root`. A virtual module, a
 * folder, or a URL of another host names no file.
 */
export function viteErrorFile(
  error: unknown,
  root?: string,
): string | undefined {
  if (!isRecord(error)) return;
  const { id, loc } = error;
  const place = isRecord(loc) ? loc.file : undefined;
  for (const name of [id, place])
    if (typeof name === "string" && namesFile(name)) return name;
  if (root === undefined || typeof place !== "string") return;
  const file = path.resolve(root, place);
  return fs.statSync(file, { throwIfNoEntry: false })?.isFile()
    ? file
    : undefined;
}

function namesFile(id: string): boolean {
  let file;
  try {
    file = viteFile(id);
    return !!file && !fs.statSync(file).isDirectory();
  } catch {
    // An error can name a file that does not exist.
    return !!file;
  }
}

/**
 * The file that an error of the config `file` names: a file in its `id`, the
 * first stack frame in the config bundle, or the file of its esbuild location.
 */
export function viteConfigFile(
  error: unknown,
  file: string,
  map?: SourceMap,
  offset = 0,
): string | undefined {
  const named = viteErrorFile(error);
  if (named !== undefined || !error || typeof error !== "object") return named;
  const directory = path.dirname(file);
  if (map && "stack" in error && typeof error.stack === "string") {
    // Node prints the URL of an ES module and the path of a CommonJS module.
    const names = [pathToFileURL(file).href, file].map((name) =>
      name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    );
    const position = new RegExp(`(?:${names.join("|")}):(\\d+):(\\d+)`).exec(
      error.stack,
    );
    if (position) {
      const entry = map.findEntry(
        Number(position[1]) - 1 - offset,
        Number(position[2]) - 1,
      );
      if (!("originalSource" in entry) || !entry.originalSource) return file;
      return entry.originalSource.startsWith("file:")
        ? entry.originalSource
        : path.resolve(directory, entry.originalSource);
    }
  }
  if ("errors" in error && Array.isArray(error.errors)) {
    const location: unknown = error.errors[0]?.location;
    if (
      location &&
      typeof location === "object" &&
      "file" in location &&
      typeof location.file === "string"
    ) {
      const source = path.resolve(directory, location.file);
      if (fs.existsSync(source)) return source;
    }
  }
}

/** Keep the file that an error names, or the config `file`, as its `id`. */
export function viteConfigError(
  error: unknown,
  file: string,
  map?: SourceMap,
  offset = 0,
): unknown {
  // An error can be frozen, and then keeps no file.
  if (error && typeof error === "object")
    Reflect.set(error, "id", viteConfigFile(error, file, map, offset) ?? file);
  return error;
}

export function viteConfigMap(text: string): SourceMap {
  return new SourceMap(JSON.parse(text));
}
