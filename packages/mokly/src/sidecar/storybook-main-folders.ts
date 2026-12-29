import fs from "node:fs";
import path from "node:path";

import { missingFile } from "./file-digests.js";
import { openedState } from "./file-states.js";

// The worker of a load watches the calls of `fs`, and these reads must stay out of its record.
const { closeSync, lstatSync, openSync, readdirSync, statSync } = fs;

/** What is at a path: the state of a file, the names in a folder, or `null` for nothing. */
export type PathContent = string | Set<string> | null;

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
  return folderNames(file) ?? readState(file);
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
