import path from "node:path";
import { fileURLToPath } from "node:url";

import type { ViteFetchResult } from "../generated/sidecar/ViteFetchResult.js";

import type { ModulePaths } from "./module-paths.js";

export const viteEntry = "\0mokly-entry";
export const viteJsx = "\0mokly-jsx";
export const viteDependencyJsx = "\0mokly-jsx-dependency";
export const viteProductionJsx = "\0mokly-jsx-production";

export function viteCss(file: string): string {
  return "\0mokly-css:" + Buffer.from(file).toString("base64url");
}

/** All Vite root-relative URLs and query variants pass through this boundary. */
export function viteUrl(id: string): string {
  return id.startsWith("\0") ? `/@id/__x00__${id.slice(1)}` : id;
}

export function viteId(url: string): string {
  return url.startsWith("/@id/")
    ? url.slice("/@id/".length).replace("__x00__", "\0")
    : url;
}

/** A query variant selects its underlying file for confinement. */
export function viteFile(id: string): string | undefined {
  id = viteId(id);
  if (id.startsWith("\0mokly-css:"))
    return Buffer.from(id.slice("\0mokly-css:".length), "base64url").toString();
  if (id.startsWith("file://")) return fileURLToPath(new URL(id));
  if (id.startsWith("/@fs/")) {
    id = id.slice("/@fs/".length);
    if (!path.isAbsolute(id)) id = "/" + id;
  }
  const file = id.replace(/[?#].*$/, "");
  return path.isAbsolute(file) && !id.startsWith("\0") ? file : undefined;
}

export function fetchKey(url: string, importer?: string | null): string {
  return JSON.stringify([url, importer ?? null]);
}

/** Vite's runner uses the physical importer, also for a query variant. */
export function viteImporter(
  result: Extract<ViteFetchResult, { code: string }>,
): string {
  return result.file ?? result.id;
}

/**
 * The importer that Vite recorded first for each virtual module of a graph.
 * Query variants share one importer id, so variants of two importers have none.
 */
export class ViteVirtualImporters {
  private readonly importers = new Map<
    string,
    { id: string; importer?: string }
  >();

  record(result: ViteFetchResult, importer: string | null | undefined): void {
    if (!("code" in result) || viteFile(result.id) || !importer) return;
    const id = viteImporter(result);
    const recorded = this.importers.get(id);
    if (!recorded) this.importers.set(id, { id: result.id, importer });
    else if (recorded.id !== result.id && recorded.importer !== importer)
      delete recorded.importer;
  }

  /** The file at `id`, or the nearest file that imports the virtual module `id`. */
  file(id: string | undefined): string | undefined {
    while (id !== undefined && !viteFile(id))
      id = this.importers.get(id)?.importer;
    return id;
  }
}

/** The fixed label of a module without a file. */
export function viteVirtualLabel(id: string): string {
  return viteId(id) === viteEntry ? "entry module" : "virtual module";
}

/** The logical name of a file, or a label with the file that imports the virtual module. */
export function viteName(
  paths: Pick<ModulePaths, "name">,
  id: string,
  importer?: string,
): string {
  const file = viteFile(id);
  if (!file)
    return importer === undefined
      ? viteVirtualLabel(id)
      : `${viteVirtualLabel(id)} imported by ${viteName(paths, importer)}`;
  try {
    return paths.name(file);
  } catch {
    return path.basename(file);
  }
}

export function viteModuleSuffix(id: string): string {
  return viteId(id).match(/[?#].*$/)?.[0] ?? "";
}

/** Preserve the runner's query variant on a portable module name. */
export function viteModuleName(
  paths: Pick<ModulePaths, "name">,
  id: string,
): string {
  return viteName(paths, id) + viteModuleSuffix(id);
}
