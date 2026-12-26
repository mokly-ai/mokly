import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

import { fileDigest, missingFile } from "./file-digests.js";

export type MainCandidate =
  | { kind: "readable"; digest: string }
  | { kind: "folder" }
  | { kind: "absent" }
  | { kind: "unreadable"; error: unknown };

/** Read a candidate without treating a failed read as an absent file. */
export async function readMainCandidate(file: string): Promise<MainCandidate> {
  try {
    const stat = await fs.stat(file);
    if (stat.isDirectory()) return { kind: "folder" };
    const digest = stat.isFile() ? await fileDigest(file) : null;
    return digest === null ? { kind: "absent" } : { kind: "readable", digest };
  } catch (error) {
    return missingFile(error)
      ? { kind: "absent" }
      : { kind: "unreadable", error };
  }
}

/**
 * The file that Storybook evaluates for the `main.*` that it selected, with the
 * files that decide it. For a folder, that is the entry file that `require`
 * selects. A folder without one stays the file, so that its load fails with
 * Storybook's own message.
 */
export async function evaluatedMain(
  main: string,
): Promise<{ file: string; inputs: string[] }> {
  if (!(await fs.stat(main)).isDirectory())
    return { file: main, inputs: [main] };
  await fs.access(main, fs.constants.R_OK | fs.constants.X_OK);
  const manifest = path.join(main, "package.json");
  try {
    const file = createRequire(main).resolve(main);
    return { file, inputs: [manifest, file] };
  } catch {
    return { file: main, inputs: [manifest, path.join(main, "index.js")] };
  }
}
