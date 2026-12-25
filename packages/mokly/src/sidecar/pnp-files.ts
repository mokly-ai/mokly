import fs from "node:fs";
import path from "node:path";

export const pnpFileNames = [".pnp.data.json", ".pnp.cjs", ".pnp.js"];

export function regularFile(file: string): boolean {
  return fs.statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;
}

/** Native PnP discovery stops at the first regular state file, including absent higher priorities. */
export function* pnpFiles(
  directory: string,
): Generator<{ file: string; present: boolean }> {
  for (;;) {
    for (const name of pnpFileNames) {
      const file = path.join(directory, name);
      const present = regularFile(file);
      yield { file, present };
      if (present) return;
    }
    const parent = path.dirname(directory);
    if (parent === directory) return;
    directory = parent;
  }
}
