import fs from "node:fs";
import path from "node:path";
import { setTimeout } from "node:timers/promises";

import type { FolderEntries } from "../generated/sidecar/FolderEntries.js";

import {
  folderIdentity,
  pathContent,
  treeContents,
} from "./storybook-main-folders.js";
import type { PathContent } from "./storybook-main-folders.js";
import {
  allowed,
  entryStat,
  outputFolder,
  rootStat,
  skipped,
  unchanged,
  wayTo,
} from "./storybook-main-walk.js";
import type { FolderWalk } from "./storybook-main-walk.js";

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
 * after `started`. A write into a file that stays in its place changes no folder.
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
    if (!allowed(root, folder)) return;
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
      if (!allowed(root, path.dirname(file))) break;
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
      : allowed(root, folder)
        ? rootStat(folder)
        : undefined;
    if (!now?.isDirectory()) {
      settled.add(folder);
      if (!allowed(root, path.dirname(folder))) continue;
      const content = pathContent(folder);
      if (content !== undefined) changes.contents.set(folder, content);
      continue;
    }
    if (folderIdentity(now) !== before.identity) {
      made(folder);
      continue;
    }
    if (unchanged(before, now)) continue;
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
