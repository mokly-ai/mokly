import fs from "node:fs/promises";
import path from "node:path";

import { pathList } from "./copy-paths.mjs";
import { git, nulRecords, statusPaths } from "./processes.mjs";

/** What to do when the target is not a separate work tree root. */
const WORK_TREE_HELP =
  "Run git init in a new folder, or clone the public repository, and pass the root of that work tree.";

/**
 * Check the target before the copy writes anything. The target is the root
 * of a Git work tree. It is not the source, inside the source, or a folder
 * that contains the source, and it does not share the Git repository of the
 * source, as a linked worktree does. The checks compare real paths. A target
 * that passes them must hold no local data that the copy can overwrite or
 * delete. Resolve the real path of the target and each problem found.
 */
export async function checkTarget(target, source, env) {
  const sourceRoot = await fs.realpath(source);
  const root = await realPath(target);
  if (root === undefined)
    return {
      root: target,
      problems: [`TARGET ${target} does not exist. ${WORK_TREE_HELP}`],
    };
  const problems = [];
  if (root === sourceRoot)
    problems.push(
      `TARGET ${target} is the source repository. Pass the root of another work tree, such as a clone of the public repository.`,
    );
  else if (isInside(root, sourceRoot))
    problems.push(
      `TARGET ${target} is inside the source repository ${sourceRoot}. Pass a folder outside the source.`,
    );
  else if (isInside(sourceRoot, root))
    problems.push(
      `TARGET ${target} contains the source repository ${sourceRoot}. Pass a folder outside the source.`,
    );
  else if (await sharesRepository(root, sourceRoot, env))
    problems.push(
      `TARGET ${target} shares the Git repository of the source repository ${sourceRoot}. ${WORK_TREE_HELP}`,
    );
  if ((await workTreeRoot(root, env)) !== root)
    problems.push(
      `TARGET ${target} is not the root of a Git work tree. ${WORK_TREE_HELP}`,
    );
  if (problems.length === 0)
    problems.push(...(await localData(target, root, env)));
  return { root, problems };
}

/**
 * Refuse a target with an untracked file, an ignored file, or a change against
 * its HEAD, staged or not. The copy would overwrite or delete such data, and
 * Git cannot restore it. Refuse also an index entry with the assume-unchanged
 * or the skip-worktree bit, because `git status` does not show an edit under
 * it. A new repository and a fresh clone hold none of these.
 */
async function localData(target, root, env) {
  const problems = [];
  const args = ["status", "--porcelain", "-z", "--ignored"];
  const output = await git(root, [...args, "--untracked-files=all"], { env });
  const paths = statusPaths(output);
  if (paths.length > 0)
    problems.push(
      `TARGET ${target} holds untracked, ignored, or changed files: ${pathList(paths)}. The copy would overwrite or delete them. Copy into a fresh clone of the public repository.`,
    );
  const listing = await git(root, ["ls-files", "-v", "-z"], { env });
  const hidden = nulRecords(listing)
    .filter((record) => /^[a-zS]/.test(record))
    .map((record) => record.slice(2));
  if (hidden.length > 0)
    problems.push(
      `TARGET ${target} holds index entries that Git hides with assume-unchanged or skip-worktree: ${pathList(hidden)}. The copy could delete a hidden edit. Copy into a fresh clone without these settings.`,
    );
  return problems;
}

async function realPath(name) {
  try {
    return await fs.realpath(name);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return undefined;
    throw error;
  }
}

/** The real path of the root of the work tree that holds a folder, if one does. */
async function workTreeRoot(folder, env) {
  try {
    const root = await git(folder, ["rev-parse", "--show-toplevel"], { env });
    return await fs.realpath(root.trim());
  } catch {
    return undefined;
  }
}

/**
 * Whether two folders use one Git repository, as the linked worktrees of a
 * repository do. A commit in the target would then land in the history of
 * the source.
 */
async function sharesRepository(target, source, env) {
  const targetDirectory = await commonDirectory(target, env);
  return (
    targetDirectory !== undefined &&
    targetDirectory === (await commonDirectory(source, env))
  );
}

/**
 * The real path of the Git directory that the worktrees of the repository of
 * a folder share. Git can print it relative to the folder.
 */
async function commonDirectory(folder, env) {
  try {
    const output = await git(folder, ["rev-parse", "--git-common-dir"], {
      env,
    });
    return await fs.realpath(path.resolve(folder, output.trim()));
  } catch {
    return undefined;
  }
}

function isInside(child, parent) {
  const relative = path.relative(parent, child);
  return (
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}
