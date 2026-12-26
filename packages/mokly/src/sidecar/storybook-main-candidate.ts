import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

import { fileDigest, missingFile } from "./file-digests.js";
import { isRecord } from "./load-storybook-main.js";

// The worker replaces the functions of `fs` to record the reads of the load.
const { readFile } = fs;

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

/** The file that Storybook evaluates for a selected `main.*`. */
interface EvaluatedMain {
  file: string;
  /** The evaluated file, with the `package.json` that can name it. */
  inputs: string[];
  /** The paths that `require` tries for the entry file of a folder. */
  lookups: string[];
}

/**
 * For a folder, find the entry file that `require` selects. A folder without
 * one stays the file, so that its load fails with Storybook's own message.
 */
export async function evaluatedMain(main: string): Promise<EvaluatedMain> {
  if (!(await fs.stat(main)).isDirectory())
    return { file: main, inputs: [main], lookups: [] };
  await fs.access(main, fs.constants.R_OK | fs.constants.X_OK);
  const manifest = path.join(main, "package.json");
  const require = createRequire(main);
  const lookups: string[] = [];
  const unreadable: string[] = [];
  for (const candidate of entryCandidates(
    main,
    await manifestMain(manifest),
    Object.keys(require.extensions),
  )) {
    const { kind } = await readMainCandidate(candidate);
    (kind === "unreadable" ? unreadable : lookups).push(candidate);
    if (kind === "readable") break;
  }
  try {
    const file = require.resolve(main);
    return { file, inputs: [manifest, file], lookups };
  } catch {
    // Serve cannot watch a path in another folder that Mokly cannot open.
    const failed = unreadable.filter((file) => path.dirname(file) === main);
    return { file: main, inputs: [manifest, main, ...failed], lookups };
  }
}

/** The paths that `require` tries for the entry file of a folder, in its order. */
function entryCandidates(
  folder: string,
  main: string | undefined,
  extensions: string[],
): string[] {
  const extended = (file: string) =>
    extensions.map((extension) => file + extension);
  const index = extended(path.join(folder, "index"));
  if (!main) return index;
  const named = path.resolve(folder, main);
  return [
    named,
    ...extended(named),
    ...extended(path.join(named, "index")),
    ...index,
  ];
}

async function manifestMain(manifest: string): Promise<string | undefined> {
  try {
    const json: unknown = JSON.parse(await readFile(manifest, "utf8"));
    return isRecord(json) && typeof json.main === "string"
      ? json.main
      : undefined;
  } catch {
    return undefined;
  }
}
