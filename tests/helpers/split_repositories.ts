/** Real Git repositories for the tests of the split script. */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";
import { promisify } from "node:util";

import {
  CopyFailure,
  copyPublicPaths,
  type CopyReport,
  type ToolRunner,
} from "../../scripts/split/public-copy.mjs";

import { isolatedGitEnvironment } from "./source_tree_types.js";

const execute = promisify(execFile);

/** A fixture file: text, an executable file, or a symlink. */
export type FixtureFile =
  string | { readonly executable: string } | { readonly symlinkTo: string };

/** The folder of the repositories of one test, with an empty Git config. */
export interface Workspace {
  readonly folder: string;
  git(cwd: string, ...args: string[]): Promise<string>;
  /**
   * Copy with this runner for Cargo and npm. The default runner fails, as most
   * fixtures hold no root manifest.
   */
  copy(
    source: string,
    target: string,
    runner?: ToolRunner,
  ): Promise<CopyReport>;
}

export async function workspace(t: TestContext): Promise<Workspace> {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-split-"));
  t.after(() => fs.rm(temporary, { recursive: true, force: true }));
  const folder = await fs.realpath(temporary);
  const config = path.join(folder, "global.gitconfig");
  const env = await isolatedGitEnvironment(config);
  const ignore = path.join(folder, "global.gitignore");
  await fs.writeFile(ignore, "");
  await fs.writeFile(
    config,
    `[user]\n\tname = Split Fixture\n\temail = split@example.invalid\n[core]\n\texcludesFile = ${ignore}\n`,
  );
  const failing: ToolRunner = (tool) =>
    Promise.reject(new Error(`the copy ran ${tool}`));
  return {
    folder,
    git: async (cwd, ...args) =>
      (await execute("git", args, { cwd, env })).stdout,
    copy: (source, target, runner = failing) =>
      copyPublicPaths({ source, target, runner, environment: env }),
  };
}

/** A new repository with these files, committed when there are any. */
export async function repository(
  space: Workspace,
  name: string,
  files: Readonly<Record<string, FixtureFile>> = {},
): Promise<string> {
  const root = path.join(space.folder, name);
  await fs.mkdir(root, { recursive: true });
  await space.git(root, "init", "-q");
  for (const [file, content] of Object.entries(files)) {
    const location = path.join(root, file);
    await fs.mkdir(path.dirname(location), { recursive: true });
    if (typeof content === "string") await fs.writeFile(location, content);
    else if ("executable" in content) {
      await fs.writeFile(location, content.executable);
      await fs.chmod(location, 0o755);
    } else await fs.symlink(content.symlinkTo, location);
  }
  if (Object.keys(files).length === 0) return root;
  await space.git(root, "add", "-A", "-f");
  await space.git(root, "commit", "-q", "-m", "fixture");
  return root;
}

/** The tracked files; with `--others`, also each untracked or ignored file. */
export async function files(
  space: Workspace,
  root: string,
  ...options: string[]
) {
  const output = await space.git(root, "ls-files", "-z", "-c", ...options);
  return output.split("\0").slice(0, -1).sort();
}

/** The failure of a copy that must fail. */
export async function copyFailure(
  copy: Promise<unknown>,
): Promise<CopyFailure> {
  try {
    await copy;
  } catch (error) {
    assert.ok(error instanceof CopyFailure);
    return error;
  }
  assert.fail("the copy passed");
}
