import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

import { fileDigest, missingFile } from "./file-digests.js";
import { isRecord } from "./load-storybook-main.js";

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
  /** The files that the load reads, by the name that selects them. */
  inputs: string[];
  /** The paths that `require` skips before the entry file of a folder. */
  skipped: string[];
}

/**
 * For a folder, find the entry file that `require` selects. A folder without
 * one stays the file, so that its load fails with Storybook's own message.
 */
export async function evaluatedMain(main: string): Promise<EvaluatedMain> {
  if (!(await fs.stat(main)).isDirectory())
    return { file: main, inputs: [main], skipped: [] };
  await fs.access(main, fs.constants.R_OK | fs.constants.X_OK);
  const manifest = path.join(main, "package.json");
  const require = createRequire(main);
  const inputs = [manifest];
  const skipped: string[] = [];
  const extensions = Object.keys(require.extensions);
  for await (const candidate of entryCandidates(main, manifest, extensions)) {
    const found = await lookUp(candidate);
    if (found !== "unreadable" && (await watchable(path.dirname(candidate))))
      (found === "file" ? inputs : skipped).push(candidate);
    if (found === "file") break;
  }
  try {
    const file = require.resolve(main);
    return { file, inputs: [...inputs, file], skipped };
  } catch {
    const index = path.join(main, "index.js");
    return { file: main, inputs: [...inputs, main, index], skipped };
  }
}

/** What `require` finds at a path. It selects only a file. */
async function lookUp(
  file: string,
): Promise<"file" | "skipped" | "unreadable"> {
  try {
    return (await fs.stat(file)).isDirectory() ? "skipped" : "file";
  } catch (error) {
    return missingFile(error) ? "skipped" : "unreadable";
  }
}

/** Whether Serve can watch a folder, or its nearest folder that exists. */
async function watchable(folder: string): Promise<boolean> {
  try {
    if ((await fs.stat(folder)).isDirectory()) {
      await fs.access(folder, fs.constants.R_OK | fs.constants.X_OK);
      return true;
    }
  } catch (error) {
    if (!missingFile(error)) return false;
  }
  return watchable(path.dirname(folder));
}

/** The paths that `require` tries for the entry file of a folder, in its order. */
async function* entryCandidates(
  folder: string,
  manifest: string,
  extensions: string[],
): AsyncGenerator<string> {
  const extended = (file: string) =>
    extensions.map((extension) => file + extension);
  yield* extended(folder);
  const main = await manifestMain(manifest);
  if (main) {
    const named = path.resolve(folder, main);
    yield named;
    yield* extended(named);
    yield* extended(path.join(named, "index"));
  }
  yield* extended(path.join(folder, "index"));
}

async function manifestMain(manifest: string): Promise<string | undefined> {
  try {
    const text = await fs.readFile(manifest, "utf8");
    const json: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
    return isRecord(json) && typeof json.main === "string"
      ? json.main
      : undefined;
  } catch {
    return undefined;
  }
}
