import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { layoutDigest } from "./layout-facts.js";
import { linkedPaths } from "./link-routes.js";
import type { ModulePaths } from "./module-paths.js";
import { withNativeFiles } from "./storybook-vite-files.js";
import {
  choiceFiles,
  failedPlaces,
  requestedPath,
} from "./vite-late-choices.js";
import type { Choices, Lookup } from "./vite-late-choices.js";
import { nodeFile } from "./vite-node-files.js";
import {
  firstManifest,
  firstReadTime,
  firstReads,
  installed,
  sharedModule,
} from "./vite-node-loads.js";

/** What one request of a module selected, or the lookups that found nothing. */
export interface Target {
  /** The full address of the module. Each query of a file can be a module of its own. */
  url?: string;
  /** The file of the module. A generated module, such as one of a `data:` address, has none. */
  file?: string;
  /** Whether a package name selected the file. The manifest of the package then decided too. */
  packaged?: boolean;
  /** The manifest whose `main` or `imports` names the file, and the paths to it through links. */
  choices?: readonly string[];
  failed: Lookup[];
}

export type Digest = string | null;

/** A file with the state that the process read first. */
interface FileState {
  file: string;
  digest: Digest;
  /** When the process read those bytes. */
  read: number;
  /** Whether Node read earlier bytes that Mokly did not keep. */
  lost?: boolean;
}

/**
 * The change time of each repository file when Node first selected it, by its real path. What
 * selects a file has the path that the lookup gives it.
 */
const loaded = new Map<string, number>();
/** The change time of each loaded file at its last use. A plugin can remove it then. */
const lastUsed = new Map<string, number>();
/** What selected a file, by its path, as the first such lookup found it. */
const choices = new Map<string, FileState>();
/** The change time of each of them when a module last used the file, and the time of that use. */
const chosen = new Map<string, { changed: number; used: number }>();

/** Keep the change time and the bytes of a file when Node first selects it. */
export function keepFirst(file: string): void {
  for (const { real } of withNativeFiles(() => firstReads(file)))
    if (!loaded.has(real)) loaded.set(real, changeTime(real));
}

/**
 * Keep the change times of the file that a module uses now, and of what selects it. `cached` tells
 * that Node did not look it up again.
 */
export function keepLast(
  { file, choices: selecting = [] }: Target,
  cached: boolean,
): void {
  const [source] =
    file === undefined || installed(file) ? [] : firstReads(file);
  if (source) lastUsed.set(source.real, changeTime(source.real));
  if (cached) selecting.forEach(keepChosen);
}

/**
 * Keep the first state of each file that made Node take `file`, and name those files. `named`
 * tells whether a `#` name led to the package of the file.
 */
export function keepChoices(
  paths: ModulePaths | undefined,
  lookups: readonly Lookup[],
  file: string,
): { files: string[]; named: boolean } {
  if (!paths) return { files: [], named: false };
  // A Storybook setup can write what it finds, so these reads are not its own.
  const found = withNativeFiles(() =>
    lookups.map((lookup) => {
      const choices = choiceFiles(paths, lookup, file);
      return { files: keepStates(choices), named: !!choices.packaged };
    }),
  );
  const files = new Set(found.flatMap(({ files }) => files));
  files.forEach(keepChosen);
  return { files: [...files], named: found.some(({ named }) => named) };
}

/** The module or the plugin can remove the file after its use, or put an earlier one back. */
function keepChosen(file: string): void {
  chosen.set(file, { changed: changeTime(file), used: Date.now() });
}

function keepStates({ files, outdated }: Choices): string[] {
  for (const file of files) {
    if (choices.has(file)) continue;
    const digest = layoutDigest(file) ?? null;
    const first = firstManifest(file);
    // Another module can have the same manifest, and it can change before it selects this one.
    const current = !outdated && first?.digest !== digest;
    // Node can read a manifest before its first lookup here, such as one of the setup.
    const lost =
      outdated &&
      (!first || first.digest === digest) &&
      changeTime(file) > performance.timeOrigin;
    const state = (!current && first) || { digest, read: Date.now() };
    choices.set(file, { file, ...state, ...(lost && { read: 0, lost }) });
    if (current || !loaded.has(file)) loaded.set(file, changeTime(file));
  }
  return files;
}

/** Whether a target can hold a file of the repository. */
export function hasFile({ url, file, failed }: Target): boolean {
  if (file !== undefined) return firstReads(file).length > 0;
  return (
    url === undefined &&
    failed.some((lookup) => requestedPath(lookup) !== undefined)
  );
}

/**
 * The repository files of a target with their first states, or the places that gave no file. Both
 * with the files that selected them.
 */
export function targetFiles(paths: ModulePaths, target: Target): FileState[] {
  const states =
    target.file === undefined
      ? failedFiles(paths, target.failed)
      : loadedFiles(target.file, target);
  return states.filter(({ file }) => paths.repositoryOwned(file));
}

function loadedFiles(
  file: string,
  { packaged, choices: selecting = [] }: Target,
): FileState[] {
  const read = firstReadTime(file);
  return [
    ...firstReads(file)
      .slice(0, packaged ? 2 : 1)
      .map(({ real, digest }) => ({
        file: real,
        digest: digest || (layoutDigest(real) ?? null),
        read,
      })),
    ...choiceStates(selecting),
  ];
}

function failedFiles(
  paths: ModulePaths,
  failed: readonly Lookup[],
): FileState[] {
  const { manifests, absent } = failedPlaces(paths, failed);
  const read = Date.now();
  return [
    ...choiceStates(keepStates(manifests)),
    ...absent.map((file) => ({ file, digest: null, read })),
  ];
}

function choiceStates(files: readonly string[]): FileState[] {
  return files.flatMap((file) => choices.get(file) ?? []);
}

/** The change time of a file when Node first selected it. */
export function firstChange(file: string): number {
  return loaded.get(file) ?? 0;
}

/**
 * The change time of a file now, or at its last use when a plugin removed it since then. For what
 * selected a file after `started`, the change time at that use.
 */
export function lastChange(file: string, started: number): number {
  const choice = chosen.get(file);
  if (choice && choice.used >= started) return choice.changed;
  return changeTime(file) || (lastUsed.get(file) ?? choice?.changed ?? 0);
}

/**
 * The change time also covers a file whose modification time a program set, and each link that
 * leads to the file. It has whole milliseconds, as `Date.now` has, because a use can follow a
 * write in the same one.
 */
export function changeTime(file: string): number {
  try {
    const links =
      fs.realpathSync.native(file) === file
        ? []
        : [...linkedPaths(path.parse(file).root, file)];
    const states = [
      fs.statSync(file),
      ...links.map(({ link }) => fs.lstatSync(link)),
    ];
    return Math.floor(Math.max(...states.map(({ ctimeMs }) => ctimeMs)));
  } catch {
    return 0;
  }
}

/** The path of a caller without the query of `tsx`. Generated code can have none. */
export function callerFile(filename: string | null): string | undefined {
  return filename?.includes("?")
    ? nodeFile(pathToFileURL(filename).href)
    : (filename ?? undefined);
}

/**
 * The keys for the requests of a module. A `require` names only the file of its caller, so it counts
 * for each query of the file. All queries of a CommonJS module share its imports too.
 */
export function callers(
  url: string | undefined,
  file: string | undefined,
): string[] {
  if (url === undefined) return [];
  if (file === undefined) return [url];
  const address = sharedModule(file) ? [pathToFileURL(file).href] : [];
  return [url, file, ...address];
}
