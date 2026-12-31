import fs from "node:fs";
import path from "node:path";

import { missingFile, skippedMetadata } from "./file-digests.js";
import { openedState } from "./file-states.js";

// The worker of a load watches the calls of `fs`, and these reads must stay out of its record.
const { closeSync, lstatSync, openSync, readdirSync, readlinkSync, statSync } =
  fs;

/** A link that leads to a folder or to nothing. */
export interface FolderLink {
  /** The target as the link writes it. */
  target: string;
  /** The identity of the folder that the link reaches, or an empty text for nothing. */
  folder: string;
}

/**
 * What is at a path: the state of a file, the names in a folder, a link that leads to no file, or
 * `null` for nothing.
 */
export type PathContent = string | Set<string> | FolderLink | null;

/** Serve never watches these folders below another one, and they can hold very many files. */
const unwatched = new Set([".git", "node_modules"]);

/** The state of a path, or `null` for no file. A folder and an unreadable file have none. */
function readState(file: string): string | null | undefined {
  try {
    const fd = openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
    try {
      return openedState(fd);
    } finally {
      closeSync(fd);
    }
  } catch (error) {
    return missingFile(error) ? null : undefined;
  }
}

/**
 * The identity of a folder, which another folder at the same path does not have. The core writes
 * the same text. Windows gives the number of a folder in more than one form.
 */
export function folderIdentity(stat: fs.BigIntStats): string {
  const born = String(stat.birthtimeNs);
  return process.platform === "win32"
    ? born
    : `${BigInt.asUintN(64, stat.dev)}:${BigInt.asUintN(64, stat.ino)}:${born}`;
}

/** The link at a path, unless it leads to a file or Mokly cannot look behind it. */
function folderLink(file: string): FolderLink | undefined {
  let target: string;
  try {
    target = readlinkSync(file);
  } catch {
    return undefined;
  }
  try {
    const stat = statSync(file, { bigint: true });
    return stat.isDirectory()
      ? { target, folder: folderIdentity(stat) }
      : undefined;
  } catch (error) {
    return skippedMetadata(error) ? { target, folder: "" } : undefined;
  }
}

export function isFolderLink(
  content: PathContent | undefined,
): content is FolderLink {
  return (
    typeof content === "object" && content !== null && !(content instanceof Set)
  );
}

/** Whether two looks at a path that is no folder found the same. */
export function sameContent(
  left: PathContent | undefined,
  right: PathContent,
): boolean {
  return (
    left === right ||
    (isFolderLink(left) && isFolderLink(right) && left.target === right.target)
  );
}

/** The names in the real folder at a path. A link to a folder and each other path have none. */
export function folderNames(folder: string): Set<string> | undefined {
  try {
    return lstatSync(folder).isDirectory()
      ? new Set(readdirSync(folder))
      : undefined;
  } catch {
    return undefined;
  }
}

/** What is at `file` now, without the files below a folder. */
export function pathContent(file: string): PathContent | undefined {
  const names = folderNames(file);
  if (names) return names;
  const state = readState(file);
  return typeof state === "string" ? state : (folderLink(file) ?? state);
}

/** What is at `file` and at each path below it. A path that gives no content is left out. */
export function* treeContents(file: string): Generator<[string, PathContent]> {
  const content = pathContent(file);
  if (content !== undefined) yield [file, content];
  if (!(content instanceof Set)) return;
  for (const name of content)
    if (!unwatched.has(name)) yield* treeContents(path.join(file, name));
}

/** What is at `target` and at each path below it that a copy of `source` can write. */
export function* copiedContents(
  source: string,
  target: string,
): Generator<[string, PathContent]> {
  for (const [file, content] of treeContents(target))
    if (isThere(path.join(source, path.relative(target, file))))
      yield [file, content];
}

function isThere(file: string): boolean {
  try {
    return lstatSync(file, { throwIfNoEntry: false }) !== undefined;
  } catch {
    return false;
  }
}

/**
 * Whether a folder can have been made again since `time`: an entry of the folder above changed,
 * and the folder too.
 */
export function remadeSince(folder: string, time: number): boolean {
  try {
    return (
      statSync(path.dirname(folder)).mtimeMs >= time &&
      statSync(folder).ctimeMs >= time
    );
  } catch {
    return false;
  }
}
