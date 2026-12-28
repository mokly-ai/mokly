import path from "node:path";

import { pathCharacter, pathEnd, printedName } from "./diagnostic-paths.js";
import { detail, SidecarError } from "./errors.js";
import { testedViteRange } from "./load-storybook-main.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import {
  viteEntry,
  viteFile,
  viteId,
  viteName,
  viteVirtualLabel,
} from "./vite-urls.js";

const virtualId =
  /\0[^\s"'`<>),;]+|\b(?:virtual:|mokly:)[^\s"'`<>),;]+|\/@id\/[^\s"'`<>),;]+/g;
/** The start of an absolute path, with a drive whose colon joins no other path. */
const pathStart = new RegExp(
  `(?:(?<![\\w@./-])(?:file://)?(?:(?:/@fs/|/)?[A-Za-z]:[\\\\/]|/)|(?<!\\\\)\\\\\\\\(?=[^\\s"'\x60<>\\\\/]+\\\\[^\\\\/]))(?=${pathCharacter.source})`,
  "g",
);
/**
 * A NUL character that a message spells as an escape, as Node does, before an
 * id. No path holds it. In a regular expression class, or as `\0`, which CSS
 * escapes such as `\0a0` also start with, the id must have a separator.
 */
const escapedNul =
  /(?<![\w.:\\/)\]}-])(?:(?<![[^])\\(?:x00|u0000)(?=[\w@/])|\\(?:x00|u0000|0(?!\d))(?=mokly-|[\w@/][^\s"'`<>()[\],;]*[:/.]))/;
const pathOrEscapedNul = new RegExp(
  `(?<nul>${escapedNul.source})|${pathStart.source}`,
  "g",
);

/** Ask the pool to start the request with empty Node module caches. */
export class FreshViteWorker extends SidecarError {
  constructor() {
    super("fresh-worker-required", "Vite needs a fresh worker process");
  }
}

/** A setup failure with its own place, which every request reports unchanged. */
export class ViteSetupError extends SidecarError {}

/** The place of a setup failure that names no file. */
const setupLabel = "Vite setup";

/**
 * A setup failure at `file`, whatever id the error has. Without a file, the
 * failure names the setup alone.
 */
export function viteSetupFailure(
  error: unknown,
  paths: Pick<ModulePaths, "name">,
  file: string | undefined,
  version?: string,
): SidecarError {
  if (error instanceof SidecarError) return error;
  return new ViteSetupError(
    "bundle-failed",
    located(
      error,
      paths,
      file === undefined
        ? setupLabel
        : printedName(viteName(paths, file), file),
      version,
    ),
  );
}

/**
 * Keep plugin diagnostics in logical source space, including their embedded paths.
 * `importingFile` gives the file that imports a virtual module.
 */
export function viteFailure(
  error: unknown,
  paths: Pick<ModulePaths, "name">,
  id: string | undefined,
  version?: string,
  importingFile?: (id: string) => string | undefined,
): SidecarError {
  if (error instanceof SidecarError) return error;
  const data = error && typeof error === "object" ? error : {};
  const source = "id" in data && typeof data.id === "string" ? data.id : id;
  if (source === undefined)
    return viteSetupFailure(error, paths, undefined, version);
  return new SidecarError(
    "bundle-failed",
    located(
      error,
      paths,
      viteName(paths, source, importingFile?.(source)),
      version,
    ),
  );
}

function located(
  error: unknown,
  paths: Pick<ModulePaths, "name">,
  place: string,
  version: string | undefined,
): string {
  const plugin = isRecord(error) && "plugin" in error ? error.plugin : "vite";
  const [name, message] = [String(plugin), detail(error)].map((text) =>
    viteDetail(paths, text),
  );
  return `${place}: ${name}: ${message}${viteVersion(version)}`;
}

export function viteEvaluationFailure(
  error: unknown,
  paths: Pick<ModulePaths, "name">,
  version: string,
  module?: string,
): SidecarError {
  if (error instanceof SidecarError) return error;
  const message = viteDetail(paths, detail(error));
  return new SidecarError(
    "bundle-failed",
    module === undefined
      ? `Vite evaluation: ${message}${viteVersion(version)}`
      : `${module}: ${message}`,
  );
}

type StylesheetPaths = Pick<ModulePaths, "name" | "sourceRoot">;

export function viteStylesheetFailure(
  error: unknown,
  paths: StylesheetPaths,
  stylesheet: string,
): SidecarError {
  const data = isRecord(error) ? error : {};
  const plugin = viteDetail(
    paths,
    "plugin" in data ? String(data.plugin) : "vite",
    stylesheet,
  );
  const message = viteDetail(paths, detail(error), stylesheet);
  const location = stylesheetLocation(paths, stylesheet, data);
  return new SidecarError(
    "bundle-failed",
    `Vite plugin ${plugin} failed for ${location}: ${message}; fix the Vite setup or the stylesheet`,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function stylesheetLocation(
  paths: StylesheetPaths,
  stylesheet: string,
  error: Record<string, unknown>,
): string {
  const span = error.span;
  if (isRecord(span)) {
    const { start, url } = span;
    if (
      isRecord(start) &&
      typeof start.line === "number" &&
      typeof start.column === "number"
    ) {
      return position(
        paths,
        stylesheet,
        url instanceof URL ? url.href : (url ?? error.id),
        start.line + 1,
        start.column + 1,
      );
    }
  }
  const loc = error.loc;
  if (
    !isRecord(loc) ||
    typeof loc.line !== "number" ||
    typeof loc.column !== "number"
  )
    return stylesheet;
  return position(
    paths,
    stylesheet,
    loc.file ?? error.id,
    loc.line,
    loc.column + 1,
  );
}

function position(
  paths: StylesheetPaths,
  stylesheet: string,
  id: unknown,
  line: number,
  column: number,
): string {
  if (
    !Number.isInteger(line) ||
    !Number.isInteger(column) ||
    line < 1 ||
    column < 1
  )
    return stylesheet;
  if (typeof id !== "string" || id === "")
    return `${stylesheet}:${line}:${column}`;
  if (id.includes("\0") || id.startsWith("/@id/")) return stylesheet;
  try {
    const file =
      viteFile(id) ??
      (!id.includes(":")
        ? path.resolve(paths.sourceRoot, id.replace(/[?#].*$/, ""))
        : undefined);
    if (!file || !inside(paths.sourceRoot, file)) return stylesheet;
    const name = logical(paths.sourceRoot, file);
    return name ? `${name}:${line}:${column}` : stylesheet;
  } catch {
    return stylesheet;
  }
}

function viteDetail(
  paths: Pick<ModulePaths, "name">,
  message: string,
  stylesheet?: string,
): string {
  const label = (id: string) => stylesheet ?? virtualName(id);
  const text = message.replace(virtualId, label);
  let output = "";
  let index = 0;
  for (;;) {
    pathOrEscapedNul.lastIndex = index;
    const start = pathOrEscapedNul.exec(text);
    if (!start) return output + text.slice(index);
    output += text.slice(index, start.index);
    const from = start.index + start[0].length;
    index = pathEnd(text, from);
    if (start.groups?.nul) {
      pathStart.lastIndex = from;
      const next = pathStart.exec(text)?.index ?? text.length;
      index = Math.min(index, next);
      output += label(`\0${text.slice(from, index)}`);
      continue;
    }
    const value = text.slice(start.index, index);
    const location = /:\d+(?::\d+)?$/.exec(value)?.[0] ?? "";
    const file = value.slice(0, value.length - location.length);
    output += printedName(pathName(paths, file), file) + location;
  }
}

/** The label of a virtual id in a message, which punctuation can follow. */
function virtualName(id: string): string {
  const name = viteId(id);
  const entry =
    name.startsWith(viteEntry) && !/[\w-]/.test(name[viteEntry.length] ?? "");
  return viteVirtualLabel(entry ? viteEntry : id);
}

/** The name of an absolute path in a message, which can be a path of another platform. */
function pathName(paths: Pick<ModulePaths, "name">, file: string): string {
  return viteFile(file) ? viteName(paths, file) : path.win32.basename(file);
}

function viteVersion(version: string | undefined): string {
  return version ? ` (Vite ${version}; tested range ${testedViteRange})` : "";
}
