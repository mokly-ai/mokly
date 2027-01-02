import fs from "node:fs";
import type { ResolveHookContext } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { layoutDigest } from "./layout-facts.js";
import type { ModulePaths } from "./module-paths.js";
import { pathImport, probeNodeImport } from "./vite-import-probes.js";
import { required } from "./vite-node-files.js";
import { firstReadTime, firstReads } from "./vite-node-loads.js";
import { SetupRecord } from "./vite-setup-record.js";

export interface Lookup {
  specifier: string;
  context: ResolveHookContext;
}

/** What one request of a module selected, or the lookups that found nothing. */
export interface Target {
  /** The full address of the module. Each query of a file can be a module of its own. */
  url?: string;
  /** The file of the module. A generated module, such as one of a `data:` address, has none. */
  file?: string;
  /** Whether a package name selected the file. The manifest of the package then decided too. */
  packaged?: boolean;
  failed: Lookup[];
}

export type Digest = string | null;

/** The change time of each repository file, by its real path, when Node first selected it. */
const loaded = new Map<string, number>();
/** The change time of each file, by its real path, at its last use. A plugin can remove it then. */
const lastUsed = new Map<string, number>();

/** Keep the change time and the bytes of a file when Node first selects it. */
export function keepFirst(file: string): void {
  for (const { real } of firstReads(file))
    if (!loaded.has(real)) loaded.set(real, changeTime(real));
}

/** Keep the change time of a file that a module uses now. */
export function keepLast(file: string): void {
  const [source] = firstReads(file);
  if (source) lastUsed.set(source.real, changeTime(source.real));
}

/** Whether a target can hold a file of the repository. */
export function hasFile({ url, file, failed }: Target): boolean {
  if (file !== undefined) return firstReads(file).length > 0;
  return (
    url === undefined &&
    failed.some((lookup) => requestedPath(lookup) !== undefined)
  );
}

/** The path that a request without a file names. Nothing for a package and for a bad address. */
function requestedPath({ specifier, context }: Lookup): string | undefined {
  const named = pathImport(specifier);
  if (required(context.conditions)) return named ? specifier : undefined;
  if (!named && !specifier.startsWith("file:")) return;
  try {
    const file = fileURLToPath(new URL(specifier, context.parentURL));
    return named && !path.isAbsolute(specifier) ? specifier : file;
  } catch {
    return undefined;
  }
}

/**
 * The repository files of a target with their first states and the time of that read, or the
 * places that gave no file.
 */
export function targetFiles(
  paths: ModulePaths,
  { file, packaged, failed }: Target,
): { file: string; digest: Digest; read: number }[] {
  if (file !== undefined) {
    const read = firstReadTime(file);
    return firstReads(file)
      .slice(0, packaged ? 2 : 1)
      .filter(({ real }) => paths.repositoryOwned(real))
      .map(({ real, digest }) => ({
        file: real,
        digest: digest || (layoutDigest(real) ?? null),
        read,
      }));
  }
  const record = new SetupRecord(paths);
  for (const lookup of failed) {
    const requested = requestedPath(lookup);
    const { parentURL, conditions } = lookup.context;
    if (requested !== undefined)
      probeNodeImport(record, paths, requested, parentURL, new Set(conditions));
  }
  return [...record.probes].flatMap(([file, probe]) =>
    probe ? [] : [{ file, digest: null, read: Date.now() }],
  );
}

/** The change time of a file when Node first selected it. */
export function firstChange(file: string): number {
  return loaded.get(file) ?? 0;
}

/** The change time of a file now, or at its last use when a plugin removed it since then. */
export function lastChange(file: string): number {
  return changeTime(file) || (lastUsed.get(file) ?? 0);
}

/**
 * The change time also covers a file whose modification time a program set. It has whole
 * milliseconds, as `Date.now` has, because a use can follow a write in the same one.
 */
export function changeTime(file: string): number {
  try {
    const states = [fs.lstatSync(file), fs.statSync(file)];
    return Math.floor(Math.max(...states.map(({ ctimeMs }) => ctimeMs)));
  } catch {
    return 0;
  }
}
