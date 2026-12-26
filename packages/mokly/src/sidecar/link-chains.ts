import fs from "node:fs";
import path from "node:path";

import { missingFile, skippedMetadata } from "./file-digests.js";

// Storybook's setup replaces these functions of `fs` to record its own reads.
const { lstatSync, readlinkSync, statSync } = fs;

/** esbuild follows this many links to a file. The operating system stops at a lower number. */
const LINK_LIMIT = 255;
const separator = path.sep === "\\" ? /[\\/]/ : path.sep;

/** Whether the operating system cannot follow the links of a path, which can lead back to itself. */
export function unfollowedLink(file: string): boolean {
  try {
    statSync(file, { throwIfNoEntry: false });
    return false;
  } catch (error) {
    return skippedMetadata(error) && !missingFile(error);
  }
}

/**
 * The real path that esbuild reaches, or `null` when nothing exists there, or when
 * the links lead back to themselves or are more than esbuild follows.
 */
export function followedPath(file: string): string | null {
  try {
    return fs.realpathSync.native(file);
  } catch (error) {
    if (missingFile(error)) return null;
    if (!skippedMetadata(error)) throw error;
    return followLinks(path.resolve(file));
  }
}

/** A `..` of a target leaves the real folder, so each name takes its turn. */
function followLinks(file: string): string | null {
  let { root: real } = path.parse(file);
  const names = file.slice(real.length).split(separator).reverse();
  let links = 0;
  while (names.length) {
    const entry = path.join(real, names.pop()!);
    if (entry === real || real.startsWith(entry)) {
      real = entry;
      continue;
    }
    let target: string;
    try {
      const stat = lstatSync(entry);
      if (!stat.isSymbolicLink()) {
        // A `..` after a file leads nowhere.
        if (names.length && !stat.isDirectory()) return null;
        real = entry;
        continue;
      }
      target = readlinkSync(entry);
    } catch (error) {
      if (missingFile(error)) return null;
      throw error;
    }
    if (++links > LINK_LIMIT) return null;
    const { root } = path.parse(target);
    if (root) real = path.resolve(real, root);
    names.push(...target.slice(root.length).split(separator).reverse());
  }
  return real;
}
