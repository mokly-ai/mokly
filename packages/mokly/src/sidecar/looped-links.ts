import { isUtf8 } from "node:buffer";
import fs from "node:fs";
import path from "node:path";

import { missingFile, skippedMetadata } from "./file-digests.js";

// Storybook's setup replaces these functions of `fs` to record its own reads.
const { lstatSync, readlinkSync, statSync } = fs;

/** esbuild follows this many links to a file. The operating system stops at a lower number. */
const LINK_LIMIT = 255;
const separator = path.sep === "\\" ? /[\\/]/ : path.sep;

/**
 * Whether the links of a path lead back to themselves, so that esbuild and Vite find
 * no file. The operating system gives the same error for a chain that is only too
 * long, but esbuild can read its file. Such a chain is no loop.
 */
export function loopedLink(file: string): boolean {
  try {
    statSync(file, { throwIfNoEntry: false });
    return false;
  } catch (error) {
    if (!skippedMetadata(error) || missingFile(error)) return false;
    return !reachesEntry(path.resolve(file));
  }
}

/** A `..` of a target leaves the real folder, so each name takes its turn. */
function reachesEntry(file: string): boolean {
  let { root: real } = path.parse(file);
  const names = file.slice(real.length).split(separator).reverse();
  let links = 0;
  while (names.length) {
    const entry = path.join(real, names.pop()!);
    if (entry === real || real.startsWith(entry)) {
      real = entry;
      continue;
    }
    let target: Buffer;
    try {
      if (!lstatSync(entry).isSymbolicLink()) {
        real = entry;
        continue;
      }
      target = readlinkSync(entry, { encoding: "buffer" });
    } catch (error) {
      if (missingFile(error)) return false;
      throw error;
    }
    // A string cannot hold such a name, so the walk cannot show a loop.
    if (!isUtf8(target)) return true;
    if (++links > LINK_LIMIT) return false;
    const text = target.toString();
    const { root } = path.parse(text);
    if (root) real = path.resolve(real, root);
    names.push(...text.slice(root.length).split(separator).reverse());
  }
  return true;
}
