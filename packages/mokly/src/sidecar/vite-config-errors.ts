import fs from "node:fs";
import { SourceMap } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { isRecord } from "./load-storybook-main.js";
import type { SetupRecord } from "./vite-setup-record.js";
import { viteFile } from "./vite-urls.js";

/**
 * The file in the `id` of an error, or else in its `loc`, as Vite's own errors
 * give it. A relative `loc` names a file under `root`. A virtual module, a
 * folder, or a URL of another host names no file.
 */
function viteErrorFile(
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

/** The authored file of a line and a column of a loaded config bundle. */
export type BundleSources = (
  line: number,
  column: number,
) => string | undefined;

/**
 * The sources of a config bundle from its source map, whose relative names start
 * at `directory`. The loaded code has `offset` lines before the bundle.
 */
export function bundleSources(
  map: string,
  directory: string,
  offset: number,
): BundleSources {
  const sources = new SourceMap(JSON.parse(map));
  return (line, column) => {
    const entry = sources.findEntry(line - 1 - offset, column - 1);
    if (!("originalSource" in entry) || !entry.originalSource) return;
    return entry.originalSource.startsWith("file:")
      ? frameFile(entry.originalSource)
      : path.resolve(directory, entry.originalSource);
  };
}

/**
 * The place of a stack frame: the URL of an ES module or the path of a CommonJS
 * module, with its line and column.
 */
const framePlace =
  /^[ \t]+at .*?(?<=[\s(])(file:\/\/|\/|[a-z]:[\\/]|\\\\)(.*?):(\d+):(\d+)(?=[),]|$)/gim;

/** The modules that load a config. Their callers belong to another config. */
const loaders = new Set(
  ["./vite-config.js", "./vite-config-bundle.js"].map((name) =>
    fileURLToPath(new URL(name, import.meta.url)),
  ),
);

/**
 * The authored module of the first stack frame that has one, whichever loader
 * loaded it: Mokly, in a config bundle, or Node. A frame of a bundle without an
 * authored source belongs to a helper of the bundle, whose caller is in the same
 * bundle. Without that caller, it gives the config file.
 */
function frameModule(stack: string, record: SetupRecord): string | undefined {
  let config: string | undefined;
  for (const [, start, rest, line, column] of stack.matchAll(framePlace)) {
    const file = frameFile(start! + rest!);
    if (file === undefined) continue;
    if (loaders.has(file)) break;
    const sources = record.bundles.get(file);
    const module = sources ? sources(Number(line), Number(column)) : file;
    // A URL keeps a `#` or a `?` of a file name apart from a query.
    if (module !== undefined && record.authored(module, !!sources)) {
      if (config !== undefined && config !== file) break;
      return pathToFileURL(module).href;
    }
    if (sources) config ??= file;
  }
  return config;
}

function frameFile(place: string): string | undefined {
  if (!/^file:/i.test(place)) return place;
  try {
    return fileURLToPath(place);
  } catch {
    // A frame or a source map can name a URL of another host.
    return;
  }
}

/**
 * The file that a failure of a setup names: a file in the `id` or the `loc` of
 * the error, the authored module of its stack, or the file of its esbuild
 * location. `file` is the config that failed to load. A relative `loc` starts at
 * `root`.
 */
export function viteSetupFile(
  error: unknown,
  record: SetupRecord,
  { file, root }: { file?: string; root?: string },
): string | undefined {
  const named = viteErrorFile(error, root);
  if (named !== undefined || !error || typeof error !== "object") return named;
  if ("stack" in error && typeof error.stack === "string") {
    const module = frameModule(error.stack, record);
    if (module !== undefined) return module;
  }
  if (!("errors" in error) || !Array.isArray(error.errors)) return;
  const location: unknown = error.errors[0]?.location;
  if (!isRecord(location) || typeof location.file !== "string") return;
  // The optional file loads before the configs that it loads.
  const configs =
    file === undefined ? [...record.bundles.keys()].reverse() : [file];
  for (const config of configs) {
    const source = path.resolve(path.dirname(config), location.file);
    if (fs.existsSync(source)) return source;
  }
}

/** Keep the file that an error names, or the config `file`, as its `id`. */
export function viteConfigError(
  error: unknown,
  record: SetupRecord,
  file: string,
): unknown {
  // An error can be frozen, and then keeps no file.
  if (error && typeof error === "object")
    Reflect.set(error, "id", viteSetupFile(error, record, { file }) ?? file);
  return error;
}
