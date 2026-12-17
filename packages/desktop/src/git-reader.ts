import { createHash } from "node:crypto";
import { realpath, stat } from "node:fs/promises";
import { basename, dirname, isAbsolute, resolve } from "node:path";

import { createGitCommand } from "./git-command.js";
import type { RepositoryIdentity } from "./local-bridge.js";
import { remoteIdentity } from "./remote-identity.js";
import { missingFile, type StoredRepository } from "./repository-store.js";

const worktreeArgs = ["worktree", "list", "--porcelain"];
const configArgs = ["ls-files", "-z", "--", ":(glob)**/mokly.config.json"];

interface Worktree {
  folder: string;
  branch: string | null;
  bare: boolean;
}

export interface Checkout {
  id: string;
  folder: string;
  branch: string | null;
}

export interface CheckoutTarget extends Checkout {
  configPath: string;
}

interface GitDependencies {
  run(folder: string, args: string[]): Promise<string>;
  directory(folder: string): Promise<string | null>;
  warn(error: unknown): void;
}

function worktrees(output: string, delimiter: "\0" | "\n"): Worktree[] {
  const rows: Worktree[] = [];
  const branchPrefix = "branch refs/heads/";
  let current: Worktree | undefined;
  for (const line of output.split(delimiter)) {
    if (line.startsWith("worktree ")) {
      current = {
        folder: line.slice(9),
        branch: null,
        bare: false,
      };
      rows.push(current);
    } else if (!line) current = undefined;
    else if (current && line === "bare") current.bare = true;
    else if (current && line.startsWith(branchPrefix))
      current.branch = line.slice(branchPrefix.length);
  }
  return rows;
}

function outsideRepository(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 128 &&
    "stderr" in error &&
    typeof error.stderr === "string" &&
    /^fatal: (not a git repository|this operation must be run in a work tree)\b/.test(
      error.stderr,
    )
  );
}

export function checkoutId(realRoot: string, configPath: string): string {
  return createHash("sha256")
    .update(`${realRoot}\n${configPath}\n`)
    .digest("hex")
    .slice(0, 16);
}

function configurations(output: string): string[] {
  const paths = new Set(output.split("\0").filter(Boolean));
  return [...paths].sort(
    (a, b) =>
      a.split("/").length - b.split("/").length || (a < b ? -1 : Number(a > b)),
  );
}

export function createGitReader(dependencies: GitDependencies) {
  const { run, directory, warn } = dependencies;

  async function legacyWorktrees(folder: string): Promise<Worktree[]> {
    const rows = worktrees(await run(folder, worktreeArgs), "\n");
    const [main] = rows;
    if (!main) return rows;
    try {
      const common = (
        await run(folder, ["rev-parse", "--git-common-dir"])
      ).replace(/\n$/, "");
      if (common) {
        const real = await directory(resolve(folder, common));
        if (real !== null)
          main.folder = basename(real) === ".git" ? dirname(real) : real;
      }
    } catch {
      // Keep the first row when Git's common directory cannot be read.
    }
    return rows;
  }

  async function listWorktrees(folder: string): Promise<Worktree[]> {
    try {
      return worktrees(await run(folder, [...worktreeArgs, "-z"]), "\0");
    } catch (error) {
      // Git before 2.36 reports an unknown option with status 129.
      if (
        typeof error !== "object" ||
        error === null ||
        !("code" in error) ||
        error.code !== 129
      )
        throw error;
      return legacyWorktrees(folder);
    }
  }

  return {
    async origin(folder: string): Promise<RepositoryIdentity | null> {
      const warning = { code: "GIT_ORIGIN_READ_FAILED" };
      let output: string;
      try {
        output = await run(folder, ["remote", "get-url", "--", "origin"]);
      } catch (error) {
        if (
          typeof error !== "object" ||
          error === null ||
          !("code" in error) ||
          error.code !== 2
        )
          warn(warning);
        return null;
      }
      const line = output.endsWith("\n") ? output.slice(0, -1) : output;
      if (line === "" || /[\r\n]/.test(line)) {
        warn(warning);
        return null;
      }
      return remoteIdentity(line);
    },
    async readFolder(folder: string) {
      try {
        const [main] = await listWorktrees(folder);
        if (!main || !isAbsolute(main.folder)) return null;
        const root = (
          await run(folder, ["rev-parse", "--show-toplevel"])
        ).replace(/\n$/, "");
        const realRoot = await directory(root);
        if (realRoot === null) return null;
        return {
          repositoryFolder: main.folder,
          name: basename(main.folder),
          realRoot,
          configurations: configurations(await run(root, configArgs)),
        };
      } catch (error) {
        if (outsideRepository(error)) return null;
        throw error;
      }
    },
    async checkouts(repository: StoredRepository): Promise<Checkout[]> {
      const rows = await listWorktrees(repository.folder);
      const checked = await Promise.all(
        rows.map(async ({ folder, bare, branch }) => {
          if (bare || !isAbsolute(folder)) return null;
          try {
            const real = await directory(folder);
            return real === null
              ? null
              : { id: checkoutId(real, repository.configPath), folder, branch };
          } catch (error) {
            warn(error);
            return null;
          }
        }),
      );
      return checked.filter((entry) => entry !== null);
    },
  };
}

export function systemGitReader(
  environment: NodeJS.ProcessEnv,
  loginPath: () => Promise<string | undefined>,
  warn: GitDependencies["warn"],
) {
  return createGitReader({
    run: createGitCommand(environment, loginPath),
    async directory(folder) {
      try {
        const real = await realpath(folder);
        return (await stat(real)).isDirectory() ? real : null;
      } catch (error) {
        if (missingFile(error)) return null;
        throw error;
      }
    },
    warn,
  });
}
