import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import { repositoryRoot } from "./fixture.js";

const execute = promisify(execFile);
const PUBLIC_PATHS = "scripts/split/public-paths.txt";
const WORKFLOWS = ".github/workflows";
const ACTIONS = ".github/actions";

/**
 * The workflow files that a glob of the public path list names, such as
 * `.github/workflows/ci.yml`. The public tests audit only these files, so they
 * never read a private workflow. The private tests audit the others.
 */
export async function publicWorkflowFiles(): Promise<string[]> {
  const isPublic = await publicPaths(repositoryRoot, repositoryRoot);
  return (await workflowFiles(repositoryRoot)).filter((file) =>
    isPublic.has(file),
  );
}

/** The public workflow files and the public composite action files. */
export async function publicAutomationFiles(): Promise<string[]> {
  const isPublic = await publicPaths(repositoryRoot, repositoryRoot);
  const entries = await fs.readdir(path.join(repositoryRoot, ACTIONS), {
    withFileTypes: true,
  });
  const actions = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => `${ACTIONS}/${entry.name}/action.yml`)
    .filter((file) => existsSync(path.join(repositoryRoot, file)))
    .filter((file) => isPublic.has(file));
  return [...(await publicWorkflowFiles()), ...actions].sort();
}

/** The workflow files of the checkout at `root`, such as `.github/workflows/ci.yml`. */
export async function workflowFiles(root: string): Promise<string[]> {
  return (await fs.readdir(path.join(root, WORKFLOWS)))
    .filter((name) => /\.ya?ml$/u.test(name))
    .map((name) => `${WORKFLOWS}/${name}`)
    .sort();
}

/**
 * The files of the checkout at `root` that a glob of the public path list at
 * `listRoot` names, relative to `root`. Git matches the globs as `:(glob)`
 * pathspecs over the tracked files and the untracked files that it does not
 * ignore, as the split does. In the shared checkout both roots are the same.
 */
export async function publicPaths(
  root: string,
  listRoot: string,
): Promise<ReadonlySet<string>> {
  const pathspecs = (
    await fs.readFile(path.join(listRoot, PUBLIC_PATHS), "utf8")
  )
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"))
    .map((glob) => `:(glob)${glob}`);
  if (pathspecs.length === 0) return new Set();
  const { stdout } = await execute(
    "git",
    [
      "ls-files",
      "--cached",
      "--others",
      "--exclude-standard",
      "-z",
      "--",
      ...pathspecs,
    ],
    { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  return new Set(stdout.split("\0").filter((file) => file !== ""));
}
