import fs from "node:fs";

import { missingFile } from "./file-digests.js";

/** A link that esbuild does not select as a file, because it reaches a folder or nothing. */
export function skippedLink(file: string): boolean {
  return fs.lstatSync(file).isSymbolicLink() && noFile(file);
}

/** A path that esbuild does not select as a file, because it reaches a folder or nothing. */
export function noFile(file: string): boolean {
  try {
    return fs.statSync(file).isDirectory();
  } catch (error) {
    if (!missingFile(error)) throw error;
    return true;
  }
}
