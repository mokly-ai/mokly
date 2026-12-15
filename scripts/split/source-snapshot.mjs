import path from "node:path";

import { git, runProcess, statusPaths } from "./processes.mjs";

/**
 * Open the commit that a copy holds: `HEAD` of the source. A temporary index
 * in the scratch folder holds its tree, so that `git ls-files` can match
 * `:(glob)` pathspecs against the commit and `git checkout-index` can write
 * its files. Only reads of the source take that index.
 */
export async function openSnapshot(source, env, scratch) {
  const args = ["rev-parse", "--verify", "--quiet", "HEAD^{commit}"];
  const head = await runProcess("git", args, { cwd: source, env });
  if (head.status !== 0)
    throw new Error(`the source ${source} has no commit to copy`);
  const commit = head.stdout.trim();
  const short = await git(source, ["rev-parse", "--short", commit], { env });
  const indexEnv = { ...env, GIT_INDEX_FILE: path.join(scratch, "index") };
  await git(source, ["read-tree", commit], { env: indexEnv });
  return {
    source,
    commit,
    short: short.trim(),
    /** The environment of a source read of the commit through the temporary index. */
    indexEnv,
    /** The text of a file of the commit, or undefined when the commit holds none. */
    async read(file) {
      const blob = ["cat-file", "blob", `${commit}:${file}`];
      const result = await runProcess("git", blob, { cwd: source, env });
      return result.status === 0 ? result.stdout : undefined;
    },
    /**
     * The paths under the globs where the source differs from the commit:
     * a staged or an unstaged change, or an untracked file.
     */
    async uncommitted(globs) {
      if (globs.length === 0) return [];
      const pathspecs = globs.map((glob) => `:(glob)${glob}`);
      const status = ["status", "--porcelain", "-z", "--untracked-files=all"];
      const output = await git(source, [...status, "--", ...pathspecs], {
        env,
      });
      return statusPaths(output);
    },
  };
}
