import path from "node:path";

import type { Generation } from "./bundle.js";
import { printedName } from "./diagnostic-paths.js";
import { thrownText } from "./diagnostic-text.js";
import { detail, SidecarError } from "./errors.js";
import { testedViteRange } from "./load-storybook-main.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import { viteDetail } from "./vite-diagnostics.js";
import type { VitePaths } from "./vite-diagnostics.js";
import { viteFile, viteName } from "./vite-urls.js";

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
  paths: VitePaths,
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
  paths: VitePaths,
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
  paths: VitePaths,
  place: string,
  version: string | undefined,
): string {
  const plugin = isRecord(error) && "plugin" in error ? error.plugin : "vite";
  const [name, message] = [detail(plugin), reported(error)].map((text) =>
    viteDetail(paths, text),
  );
  return `${place}: ${name}: ${message}${viteVersion(version)}`;
}

export function viteEvaluationFailure(
  error: unknown,
  { compiled, dependencyRoots, params }: Generation,
  names: { name(file: string): string },
  module?: string,
): SidecarError {
  if (error instanceof SidecarError) return error;
  const { sourceRoot, repositoryRoots } = params;
  const paths = { ...names, sourceRoot, dependencyRoots, repositoryRoots };
  const message = viteDetail(paths, detail(error));
  return new SidecarError(
    "bundle-failed",
    module === undefined
      ? `Vite evaluation: ${message}${viteVersion(compiled.vite!.version)}`
      : `${module}: ${message}`,
  );
}

type StylesheetPaths = VitePaths & Pick<ModulePaths, "sourceRoot">;

export function viteStylesheetFailure(
  error: unknown,
  paths: StylesheetPaths,
  stylesheet: string,
): SidecarError {
  const data = isRecord(error) ? error : {};
  const plugin = viteDetail(
    paths,
    "plugin" in data ? detail(data.plugin) : "vite",
    stylesheet,
  );
  const message = viteDetail(paths, reported(error), stylesheet);
  const location = stylesheetLocation(paths, stylesheet, data);
  return new SidecarError(
    "bundle-failed",
    `Vite plugin ${plugin} failed for ${location}: ${message}; fix the Vite setup or the stylesheet`,
  );
}

/** The text of an error. A plugin can give `this.error` a plain object with a message. */
function reported(error: unknown): string {
  return thrownText(
    error,
    (error): error is Error =>
      error instanceof Error ||
      (isRecord(error) && typeof error.message === "string"),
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

function viteVersion(version: string | undefined): string {
  return version ? ` (Vite ${version}; tested range ${testedViteRange})` : "";
}
