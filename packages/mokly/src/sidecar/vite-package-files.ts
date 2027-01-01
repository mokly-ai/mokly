import { statSync } from "node:fs";

import { FreshViteWorker } from "./vite-errors.js";

/**
 * The package files that Vite gave for Node. Vite keeps each file that it found
 * in a package, so a setup of an earlier request can give a file that is gone.
 * Only a fresh worker then finds the next file.
 */
export class VitePackageFiles {
  private readonly found = new Set<string>();
  private readonly imports = new Set<string>();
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
    else if (this.kept && this.found.has(file)) this.refuse();
  }

  /** Vite gave Node a file for the import `source` of `importer`. */
  gave(source: string, importer: string | undefined): void {
    this.imports.add(importKey(source, importer));
  }

  /**
   * Whether an import had a file for Node in an earlier request. Vite keeps, by
   * the text of the import, that Node loads it.
   */
  had(source: string, importer: string | undefined): boolean {
    return this.kept && this.imports.has(importKey(source, importer));
  }

  refuse(): never {
    this.stale = true;
    throw new FreshViteWorker();
  }
}

function importKey(source: string, importer: string | undefined): string {
  return JSON.stringify([source, importer]);
}

function isFile(file: string): boolean {
  return statSync(file, { throwIfNoEntry: false })?.isFile() === true;
}
