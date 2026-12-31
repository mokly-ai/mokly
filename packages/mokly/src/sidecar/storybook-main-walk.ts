import fs from "node:fs";
import path from "node:path";

import type { MainFolders } from "../generated/sidecar/MainFolders.js";

import { inside, sourceFile } from "./path-scope.js";
import { folderNames, pathContent } from "./storybook-main-folders.js";
import type { PathContent } from "./storybook-main-folders.js";

// The worker of a load watches the calls of `fs`, and these reads must stay out of its record.
const { lstatSync, readdirSync, realpathSync, statSync } = fs;

/** Serve watches no folder with such a name below a source root. */
export const skipped = new Set([
  ".git",
  "node_modules",
  "dist",
  "coverage",
  "target",
  "test-results",
  "playwright-report",
  ".context",
]);

export interface NamedFolder {
  stat: fs.BigIntStats;
  names: Set<string>;
}

interface WalkedFolder extends NamedFolder {
  /** The names of `names` that are folders. */
  inner: string[];
}

/** The folders of the source roots at one time. */
export interface FolderWalk {
  /** The source roots. */
  roots: readonly string[];
  /** Each folder on the way from the repository to a source root, after the folder that holds it. */
  above: Map<string, NamedFolder>;
  /** Each folder, after the folder that holds it. */
  folders: Map<string, WalkedFolder>;
  /**
   * What was at the paths, other than folders, that earlier loads changed or that lie beside one,
   * at each link on the way to a source root, and at each path of `paths`.
   */
  contents: Map<string, PathContent>;
  /** The paths of the request, each with the state of the path itself, or nothing for no path. */
  paths: Map<string, fs.BigIntStats | undefined>;
  /** The folders that hold a path of `paths` and that are not in `folders`. */
  beside: Map<string, NamedFolder>;
  /** The folders in a folder of `paths`, which the walk does not enter. */
  inner: Map<string, fs.BigIntStats>;
}

/** The paths on the way from `root` to a source root, with the source root at the end. */
export function wayTo(root: string, folder: string): string[] {
  return inside(root, folder) && folder !== root
    ? [...wayTo(root, path.dirname(folder)), folder]
    : [];
}

/**
 * Look at each folder of the source roots in `root`, without the folders behind a link. A folder
 * whose entries did not change since the walk that gave `last` is not listed again.
 */
export function walkFolders(
  root: string,
  { roots, known, paths }: MainFolders,
  last?: FolderWalk["folders"],
): FolderWalk {
  const walk: FolderWalk = {
    roots,
    above: new Map(),
    folders: new Map(),
    contents: new Map(),
    paths: new Map(),
    beside: new Map(),
    inner: new Map(),
  };
  const read = new Set(known);
  const output = outputFolder(root);
  /** `look` gives the state of a folder, and follows a link only for a source root. */
  const visit = (folder: string, look: typeof entryStat): void => {
    const stat = look(folder);
    if (!stat?.isDirectory() || folder === output || walk.folders.has(folder))
      return;
    const walked = walkedFolder(folder, stat, look, last?.get(folder));
    if (!walked) return;
    walk.folders.set(folder, walked);
    for (const name of walked.inner) {
      const file = path.join(folder, name);
      if (!skipped.has(name)) visit(file, entryStat);
    }
    if (!read.has(folder)) return;
    const inner = new Set(walked.inner);
    for (const name of walked.names) {
      const file = path.join(folder, name);
      const content = inner.has(name) ? undefined : pathContent(file);
      if (content !== undefined) walk.contents.set(file, content);
    }
  };
  for (const folder of roots) {
    for (const file of wayTo(root, folder)) {
      if (!allowed(root, path.dirname(file))) break;
      const stat = entryStat(file);
      if (stat?.isSymbolicLink()) {
        const content = pathContent(file);
        if (content !== undefined) walk.contents.set(file, content);
        continue;
      }
      if (!stat || !allowed(root, file)) break;
      const names = file === folder ? undefined : folderNames(file);
      if (names) walk.above.set(file, { stat, names });
    }
    if (allowed(root, folder)) visit(folder, rootStat);
  }
  const reaches = reachable(root);
  for (const file of paths)
    if (reaches(path.dirname(file))) lookAt(walk, root, file, last?.get(file));
  return walk;
}

/** Look at `file`, which can lie outside the source roots, and at the folder that holds it. */
function lookAt(
  walk: FolderWalk,
  root: string,
  file: string,
  last: WalkedFolder | undefined,
): void {
  const above = path.dirname(file);
  const stat = entryStat(file);
  walk.paths.set(file, stat);
  const parent = entryStat(above);
  if (parent && !walk.folders.has(above) && !walk.beside.has(above)) {
    const names = folderNames(above);
    if (names) walk.beside.set(above, { stat: parent, names });
  }
  if (!stat?.isDirectory()) {
    const content = contentIn(root, file);
    if (content !== undefined) walk.contents.set(file, content);
    return;
  }
  if (walk.folders.has(file)) return;
  const walked = walkedFolder(file, stat, entryStat, last);
  if (!walked) return;
  walk.folders.set(file, walked);
  for (const name of walked.inner) {
    const folder = path.join(file, name);
    const inner = entryStat(folder);
    if (inner) walk.inner.set(folder, inner);
  }
}

/** What is in the folder at `folder` with the state `stat`, or nothing for one without a list. */
function walkedFolder(
  folder: string,
  stat: fs.BigIntStats,
  look: typeof entryStat,
  last: WalkedFolder | undefined,
): WalkedFolder | undefined {
  if (last && unchanged(last, stat)) return last;
  try {
    let read: WalkedFolder;
    let now: fs.BigIntStats | undefined = stat;
    let tries = 3;
    // An entry can change between the two reads, and the time must belong to the names.
    do {
      const entries = readdirSync(folder, { withFileTypes: true });
      const inner = entries.filter((entry) => entry.isDirectory());
      read = {
        stat: now,
        names: new Set(entries.map((entry) => entry.name)),
        inner: inner.map((entry) => entry.name),
      };
      now = look(folder);
    } while (now && !unchanged(read, now) && --tries > 0);
    return now?.isDirectory() ? read : undefined;
  } catch {
    return undefined;
  }
}

/** Whether two states of a path belong to one folder. */
export function sameFolder(left: fs.BigIntStats, right: fs.BigIntStats) {
  return (
    left.ino === right.ino &&
    left.dev === right.dev &&
    left.birthtimeNs === right.birthtimeNs
  );
}

/**
 * Whether no entry of the folder of `walked` changed before `stat`. A program can set the time of
 * the last entry back, but not the time of the last change.
 */
export function unchanged(walked: NamedFolder, stat: fs.BigIntStats): boolean {
  return (
    sameFolder(walked.stat, stat) &&
    walked.stat.mtimeNs === stat.mtimeNs &&
    walked.stat.ctimeNs === stat.ctimeNs
  );
}

/** What `walk` found at `file`. A path whose content it does not hold gives `undefined`. */
export function walkedContent(
  walk: FolderWalk,
  file: string,
): PathContent | undefined {
  // A source root can be a link, and `folders` names what is behind it.
  if (walk.contents.has(file)) return walk.contents.get(file);
  const at = (folder: string) =>
    walk.folders.get(folder) ?? walk.above.get(folder);
  const names = at(file)?.names;
  if (names) return names;
  const above = path.dirname(file);
  const folder = at(above) ?? walk.beside.get(above);
  return folder && !folder.names.has(path.basename(file)) ? null : undefined;
}

export function outputFolder(root: string): string {
  return path.join(root, "mokly-static");
}

export function entryStat(file: string): fs.BigIntStats | undefined {
  try {
    return lstatSync(file, { bigint: true });
  } catch {
    return undefined;
  }
}

export function rootStat(folder: string): fs.BigIntStats | undefined {
  try {
    return statSync(folder, { bigint: true });
  } catch {
    return undefined;
  }
}

/** Whether a walk can look into `folder`, which can lie behind a link. */
export function allowed(root: string, folder: string): boolean {
  return within(root, folder, sourceFile);
}

/** What is at `file`, without a file that a link there reaches outside the repository. */
export function contentIn(root: string, file: string): PathContent | undefined {
  const leaves =
    entryStat(file)?.isSymbolicLink() &&
    rootStat(file)?.isFile() &&
    !within(root, file);
  return leaves ? undefined : pathContent(file);
}

/** `within` for many paths, with one look at each folder. */
export function reachable(root: string): (folder: string) => boolean {
  const known = new Map<string, boolean>();
  return (folder) => {
    const reached = known.get(folder) ?? within(root, folder);
    known.set(folder, reached);
    return reached;
  };
}

/** Whether `folder` is in the repository and not in the output, also behind its links. */
export function within(root: string, folder: string, holds = inside): boolean {
  try {
    const real = realpathSync(folder);
    return holds(root, real) && !inside(outputFolder(root), real);
  } catch {
    return false;
  }
}
