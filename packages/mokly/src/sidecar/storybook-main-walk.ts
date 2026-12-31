import fs from "node:fs";
import path from "node:path";

import type { FolderEntries } from "../generated/sidecar/FolderEntries.js";
import type { MainFolders } from "../generated/sidecar/MainFolders.js";

import { inside } from "./path-scope.js";
import {
  folderIdentity,
  pathContent,
  treeContents,
} from "./storybook-main-folders.js";
import type { PathContent } from "./storybook-main-folders.js";

// The worker of a load watches the calls of `fs`, and these reads must stay out of its record.
const { lstatSync, readdirSync, realpathSync, statSync } = fs;

/** Serve watches no folder with such a name below a source root. */
const skipped = new Set([
  ".git",
  "node_modules",
  "dist",
  "coverage",
  "target",
  "test-results",
  "playwright-report",
  ".context",
]);

interface NamedFolder {
  identity: string;
  names: Set<string>;
}

interface WalkedFolder extends NamedFolder {
  /** When an entry last appeared, left, or got another name, in nanoseconds since 1970. */
  modified: string;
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
   * and at each link on the way to a source root.
   */
  contents: Map<string, PathContent>;
}

/** The paths on the way from `root` to a source root, with the source root at the end. */
function wayTo(root: string, folder: string): string[] {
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
  { roots, known }: MainFolders,
  last?: FolderWalk["folders"],
): FolderWalk {
  const walk: FolderWalk = {
    roots,
    above: new Map(),
    folders: new Map(),
    contents: new Map(),
  };
  const read = new Set(known);
  const output = outputFolder(root);
  const visit = (folder: string, stat: fs.BigIntStats | undefined): void => {
    if (!stat?.isDirectory() || folder === output || walk.folders.has(folder))
      return;
    const walked = walkedFolder(folder, stat, last?.get(folder));
    if (!walked) return;
    walk.folders.set(folder, walked);
    for (const name of walked.inner) {
      const file = path.join(folder, name);
      if (!skipped.has(name)) visit(file, entryStat(file));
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
      const stat = entryStat(file);
      const content = pathContent(file);
      if (stat?.isSymbolicLink() && content !== undefined)
        walk.contents.set(file, content);
      else if (file !== folder && stat && content instanceof Set)
        walk.above.set(file, {
          identity: folderIdentity(stat),
          names: content,
        });
    }
    if (insideRoot(root, folder)) visit(folder, rootStat(folder));
  }
  return walk;
}

/** What is in the folder at `folder` with the state `stat`, or nothing for one without a list. */
function walkedFolder(
  folder: string,
  stat: fs.BigIntStats,
  last: WalkedFolder | undefined,
): WalkedFolder | undefined {
  const identity = folderIdentity(stat);
  const modified = String(stat.mtimeNs);
  if (last?.identity === identity && last.modified === modified) return last;
  try {
    const entries = readdirSync(folder, { withFileTypes: true });
    const inner = entries.filter((entry) => entry.isDirectory());
    return {
      identity,
      modified,
      names: new Set(entries.map((entry) => entry.name)),
      inner: inner.map((entry) => entry.name),
    };
  } catch {
    return undefined;
  }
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
  const folder = at(path.dirname(file));
  return folder && !folder.names.has(path.basename(file)) ? null : undefined;
}

/** What changed in the folders of a walk. */
export interface FolderChanges {
  /** What is now at each path that appeared, left, or changed. */
  contents: Map<string, PathContent>;
  /** Each folder that is new or whose entries changed. */
  entries: Map<string, FolderEntries>;
}

/**
 * Compare the folders of `walk` with the disk. A folder that another one replaced gives each path
 * below it. A folder whose entries changed since gives each entry that is gone or that changed
 * after `started`. A write into a file that stays in its place changes no folder.
 */
export function changedFolders(
  walk: FolderWalk,
  root: string,
  started: number,
): FolderChanges {
  const changes: FolderChanges = { contents: new Map(), entries: new Map() };
  const settled = new Set<string>();
  const made = (folder: string) => {
    settled.add(folder);
    for (const [file, content] of treeContents(folder)) {
      changes.contents.set(file, content);
      const modified =
        content instanceof Set ? entryStat(file)?.mtimeNs : undefined;
      if (modified !== undefined)
        changes.entries.set(file, { found: null, left: String(modified) });
    }
  };
  for (const folder of walk.roots)
    for (const file of wayTo(root, folder)) {
      const stat = entryStat(file);
      if (!stat?.isSymbolicLink() || changedAt(stat) < started) continue;
      const content = pathContent(file);
      if (content !== undefined) changes.contents.set(file, content);
    }
  for (const [folder, before] of walk.above) {
    const now = entryStat(folder);
    if (settled.has(path.dirname(folder))) settled.add(folder);
    else if (now?.isDirectory() && folderIdentity(now) !== before.identity)
      made(folder);
  }
  for (const [folder, before] of walk.folders) {
    if (settled.has(folder) || settled.has(path.dirname(folder))) {
      settled.add(folder);
      continue;
    }
    // Only a source root can be a link here.
    const now = !walk.roots.includes(folder)
      ? entryStat(folder)
      : insideRoot(root, folder)
        ? rootStat(folder)
        : undefined;
    if (!now?.isDirectory()) {
      settled.add(folder);
      const content = pathContent(folder);
      if (content !== undefined) changes.contents.set(folder, content);
      continue;
    }
    if (folderIdentity(now) !== before.identity) {
      made(folder);
      continue;
    }
    if (String(now.mtimeNs) === before.modified) continue;
    changes.entries.set(folder, {
      found: before.modified,
      left: String(now.mtimeNs),
    });
    const names = new Set(folderEntries(folder));
    for (const name of before.names)
      if (!names.has(name)) {
        const file = path.join(folder, name);
        settled.add(file);
        changes.contents.set(file, null);
      }
    for (const name of names) {
      const file = path.join(folder, name);
      const stat = entryStat(file);
      if (!stat) continue;
      if (stat.isDirectory()) {
        const last = walk.folders.get(file);
        const watched = !skipped.has(name) && file !== outputFolder(root);
        if (watched && last?.identity !== folderIdentity(stat)) made(file);
      } else if (!before.names.has(name) || changedAt(stat) >= started) {
        const content = pathContent(file);
        if (content !== undefined) changes.contents.set(file, content);
      }
    }
  }
  return changes;
}

function outputFolder(root: string): string {
  return path.join(root, "mokly-static");
}

function changedAt({ ctimeMs, mtimeMs }: fs.BigIntStats): number {
  return Number(ctimeMs > mtimeMs ? ctimeMs : mtimeMs);
}

function folderEntries(folder: string): string[] {
  try {
    return readdirSync(folder);
  } catch {
    return [];
  }
}

function entryStat(file: string): fs.BigIntStats | undefined {
  try {
    return lstatSync(file, { bigint: true });
  } catch {
    return undefined;
  }
}

function rootStat(folder: string): fs.BigIntStats | undefined {
  try {
    return statSync(folder, { bigint: true });
  } catch {
    return undefined;
  }
}

function insideRoot(root: string, folder: string): boolean {
  try {
    return inside(root, realpathSync(folder));
  } catch {
    return false;
  }
}
