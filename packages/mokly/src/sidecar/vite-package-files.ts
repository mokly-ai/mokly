import { statSync } from "node:fs";

import { FreshViteWorker } from "./vite-errors.js";

/**
 * The package files that Vite gave for Node. Vite keeps each file that it found
 * in a package, so a setup of an earlier request can give a file that is gone.
 * Only a fresh worker then finds the next file.
 */
export class VitePackageFiles {
  private readonly found = new Set<string>();
  /** Whether an earlier request used the setup of this request. */
  kept = false;
  /** Whether Vite gave a file that is gone. A plugin can catch the error of `check`. */
  stale = false;

  /**
   * Refuse a file that was there in an earlier lookup. Vite can also give a name
   * that never had a file, such as an optional peer or an export with a query.
   */
  check(file: string): void {
    if (isFile(file)) this.found.add(file);
    else if (this.kept && this.found.has(file)) {
      this.stale = true;
      throw new FreshViteWorker();
    }
  }
}

function isFile(file: string): boolean {
  return statSync(file, { throwIfNoEntry: false })?.isFile() === true;
}
