import fs from "node:fs/promises";
import path from "node:path";

import { link, write } from "./native_resolution.js";

/**
 * Write a package into the `node_modules` of a Vite fixture. A link to the folder of this
 * checkout first becomes a folder of the fixture, because other test files compile from the
 * shared one. A project of `consumer` cannot use the linked packages. It keeps its link, and its
 * package goes into a `node_modules` nearer to the importer.
 */
export async function installPackage(
  root: string,
  name: string,
  files: Record<string, string>,
): Promise<void> {
  const modules = path.join(root, "node_modules");
  if ((await fs.lstat(modules)).isSymbolicLink()) {
    await fs.unlink(modules);
    for (const name of ["vite", "react", "react-dom"])
      await link(path.resolve("node_modules", name), path.join(modules, name));
  }
  for (const [file, text] of Object.entries(files))
    await write(path.join(modules, name, file), text);
}
