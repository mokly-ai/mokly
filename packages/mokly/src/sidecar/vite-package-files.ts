import { statSync } from "node:fs";

import { FreshViteWorker } from "./vite-errors.js";

/**
 * The package files that Vite gave for Node. Vite keeps each file that it found
 * in a package, so a setup of an earlier request can give a file that is gone.
 * Only a fresh worker then finds the next file.
 */
export class VitePackageFiles {
  private readonly found = new Set<string>();
  private readonly imports = new Map<string, Set<string>>();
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

  /** Vite gave Node `file` for the import `source`. */
  gave(source: string, file: string): void {
    const files = this.imports.get(source) ?? new Set();
    this.imports.set(source, files.add(file));
  }

  /**
   * Whether an earlier request gave Node a file for the import `source` that is
   * gone. Vite keeps that Node loads the import by its text alone, so another
   * module can import it now.
   */
  lost(source: string): boolean {
    const files = this.imports.get(source) ?? [];
    return this.kept && [...files].some((file) => !isFile(file));
  }

  /**
   * Whether Vite still gives its earlier answer for a package import although a
   * better file arrived. The lookup `passed` that file, and the last request
   * `missed` it. When another lookup of this request missed it too, `inputs` name
   * it as missed, so the core compiles again itself.
   */
  arrived(
    passed: Iterable<string>,
    missed: Record<string, string | null> = {},
    inputs: Record<string, string | null>,
  ): boolean {
    return (
      this.kept &&
      [...passed].some(
        (file) =>
          missed[file] === null && inputs[file] !== null && isFile(file),
      )
    );
  }

  refuse(): never {
    this.stale = true;
    throw new FreshViteWorker();
  }
}

function isFile(file: string): boolean {
  return statSync(file, { throwIfNoEntry: false })?.isFile() === true;
}
