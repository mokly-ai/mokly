import fs from "node:fs/promises";
import path from "node:path";
import type { TestContext } from "node:test";

import { write } from "./native_resolution.js";

/**
 * Write a package into the `node_modules` of a fixture, and remove it after the test. That folder
 * can be a link to the one of this checkout, so no other test file can use `name`.
 */
export async function installPackage(
  context: TestContext,
  root: string,
  name: string,
  files: Record<string, string>,
): Promise<void> {
  const modules = await fs.realpath(path.join(root, "node_modules"));
  const folder = path.join(modules, name);
  context.after(() => fs.rm(folder, { recursive: true, force: true }));
  for (const [file, text] of Object.entries(files))
    await write(path.join(folder, file), text);
}
