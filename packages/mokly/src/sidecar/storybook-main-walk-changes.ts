import fs from "node:fs";
import path from "node:path";
import { setTimeout } from "node:timers/promises";

import type { FolderEntries } from "../generated/sidecar/FolderEntries.js";

import {
  pathContent,
  sameContent,
  treeContents,
} from "./storybook-main-folders.js";
import type { PathContent } from "./storybook-main-folders.js";
import {
  allowed,
  entryStat,
  outputFolder,
  reachable,
  rootStat,
  sameFolder,
  skipped,
  unchanged,
  wayTo,
  within,
} from "./storybook-main-walk.js";
import type { FolderWalk, NamedFolder } from "./storybook-main-walk.js";

/** What changed in the folders of a walk. */
export interface FolderChanges {
  /** What is now at each path that appeared, left, or changed. */
  contents: Map<string, PathContent>;
  /** Each folder that is new or whose entries changed. */
  entries: Map<string, FolderEntries>;
}

/** The clock of a file system can stand still for this time, in milliseconds. */
const clockStep = 20;

/**
 * What changed in the folders of `walk` since. A folder that changed in the present step of the
 * clock can change again without another time, so such a folder is compared once more.
 */
export async function changedFolders(
  walk: FolderWalk,
  root: string,
  started: number,
): Promise<FolderChanges> {
  const step = BigInt(Date.now() - clockStep) * 1_000_000n;
  const changes = comparedFolders(walk, root, started);
  const times = [...changes.entries.values()];
  if (!times.some(({ left }) => BigInt(left) > step)) return changes;
  await setTimeout(clockStep);
  return comparedFolders(walk, root, started);
}

/**
 * Compare the folders of `walk` with the disk. A folder that another one replaced gives each path
 * below it. A folder whose entries changed since gives each entry that is gone or that changed
 * after `started`. A write into a file that stays in its place changes no folder, so only a path
 * that the request names gives it.
 */
function comparedFolders(
  walk: FolderWalk,
  root: string,
  started: number,
): FolderChanges {
  const changes: FolderChanges = { contents: new Map(), entries: new Map() };
  const settled = new Set<string>();
  const made = (folder: string) => {
    settled.add(folder);
    if (!within(root, folder)) return;
    for (const [file, content] of treeContents(folder)) {
      changes.contents.set(file, content);
      const modified =
        content instanceof Set ? entryStat(file)?.mtimeNs : undefined;
      if (modified !== undefined)
        changes.entries.set(file, { found: null, left: String(modified) });
    }
  };
  /** The names in a folder that is still the same one. An entry of it that is gone changed. */
  const entriesChanged = (
    folder: string,
    before: NamedFolder,
    { mtimeNs }: fs.BigIntStats,
  ): Set<string> => {
    changes.entries.set(folder, {
      found: String(before.stat.mtimeNs),
      left: String(mtimeNs),
    });
    const names = new Set(folderEntries(folder));
    for (const name of before.names)
      if (!names.has(name)) {
        const file = path.join(folder, name);
        settled.add(file);
        changes.contents.set(file, null);
      }
    return names;
  };
  /** `folder` is no folder now. */
  const gone = (folder: string) => {
    settled.add(folder);
    if (!within(root, path.dirname(folder))) return;
    const content = pathContent(folder);
    if (content !== undefined) changes.contents.set(folder, content);
  };
  for (const folder of walk.roots)
    for (const file of wayTo(root, folder)) {
      if (!allowed(root, path.dirname(file))) break;
      const stat = entryStat(file);
      if (!stat?.isSymbolicLink() || changedAt(stat) < started) continue;
      const content = pathContent(file);
      if (content !== undefined) changes.contents.set(file, content);
    }
  for (const [folder, before] of walk.above) {
    const now = entryStat(folder);
    if (settled.has(path.dirname(folder))) settled.add(folder);
    else if (now?.isDirectory() && !sameFolder(now, before.stat)) made(folder);
  }
  for (const [folder, before] of walk.beside) {
    if (settled.has(folder)) continue;
    const now = entryStat(folder);
    const named = walk.paths.has(folder);
    if (!now?.isDirectory()) gone(folder);
    else if (!sameFolder(now, before.stat)) {
      // Only a named folder is watched with each path below it.
      if (named) made(folder);
      else {
        const left = String(now.mtimeNs);
        changes.entries.set(folder, { found: null, left });
      }
    } else if (!unchanged(before, now))
      for (const name of entriesChanged(folder, before, now)) {
        const file = path.join(folder, name);
        const stat = entryStat(file);
        if (stat?.isDirectory()) {
          const last = walk.inner.get(file);
          const watched = named && !skipped.has(name);
          if (watched && file !== outputFolder(root))
            if (!last || !sameFolder(last, stat)) made(file);
        } else if (!before.names.has(name)) {
          const content = pathContent(file);
          if (content !== undefined) changes.contents.set(file, content);
        }
      }
  }
  for (const [folder, before] of walk.folders) {
    if (settled.has(folder) || settled.has(path.dirname(folder))) {
      settled.add(folder);
      continue;
    }
    // Only a source root can be a link here.
    const now = !walk.roots.includes(folder)
      ? entryStat(folder)
      : allowed(root, folder)
        ? rootStat(folder)
        : undefined;
    if (!now?.isDirectory()) {
      gone(folder);
      continue;
    }
    if (!sameFolder(now, before.stat)) {
      made(folder);
      continue;
    }
    if (unchanged(before, now)) continue;
    for (const name of entriesChanged(folder, before, now)) {
      const file = path.join(folder, name);
      const stat = entryStat(file);
      if (!stat) continue;
      if (stat.isDirectory()) {
        const last = walk.folders.get(file)?.stat;
        const watched = !skipped.has(name) && file !== outputFolder(root);
        if (watched && !(last && sameFolder(last, stat))) made(file);
      } else if (
        !before.names.has(name) ||
        // The comparison of `paths` below needs no clock.
        (!walk.paths.has(file) && changedAt(stat) >= started)
      ) {
        const content = pathContent(file);
        if (content !== undefined) changes.contents.set(file, content);
      }
    }
  }
  const reaches = reachable(root);
  for (const [file, before] of walk.paths) {
    if (file === root || changes.contents.has(file)) continue;
    if (!reaches(path.dirname(file))) continue;
    const now = entryStat(file);
    if (now?.isDirectory()) {
      if (!before?.isDirectory()) made(file);
      continue;
    }
    const content = pathContent(file);
    const same =
      before?.ino === now?.ino &&
      before?.mtimeNs === now?.mtimeNs &&
      before?.ctimeNs === now?.ctimeNs &&
      sameContent(walk.contents.get(file), content ?? null);
    if (!same && content !== undefined) changes.contents.set(file, content);
  }
  return changes;
}

function changedAt({ ctimeMs, mtimeMs }: fs.BigIntStats): number {
  return Number(ctimeMs > mtimeMs ? ctimeMs : mtimeMs);
}

function folderEntries(folder: string): string[] {
  try {
    return fs.readdirSync(folder);
  } catch {
    return [];
  }
}
