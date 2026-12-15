import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { copyPaths, pathList } from "./copy-paths.mjs";
import { emptyGlobFindings, matchGlobs, readGlobLists } from "./glob-lists.mjs";
import { checkoutFiles, installCopy } from "./install-copy.mjs";
import {
  errorMessage,
  git,
  nulRecords,
  splitEnvironment,
} from "./processes.mjs";
import { generateRootFiles } from "./root-files.mjs";
import { openSnapshot } from "./source-snapshot.mjs";
import { checkTarget } from "./target-check.mjs";

/** A copy that stopped, with every problem that it found. */
export class CopyFailure extends Error {
  constructor(problems, warnings, written) {
    super(problems.join("\n"));
    this.name = "CopyFailure";
    this.problems = problems;
    this.warnings = warnings;
    this.written = written;
  }
}

/**
 * Write the public copy of one commit of the source, its `HEAD`, into the
 * target work tree, and stage it. The public files are the files of the
 * commit that a glob of the public list of the commit matches. The copy
 * checks the target and the globs first. Then it writes the public files into
 * a temporary folder, and generates and checks the public root files there.
 * Only then does it replace the tracked files of the target, stage exactly
 * the public files, and check the index of the target. It does not commit.
 */
export async function copyPublicPaths({
  source,
  target,
  runner,
  environment = process.env,
}) {
  const env = splitEnvironment(environment);
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-split-"));
  try {
    const plan = await planCopy(source, target, env, scratch);
    const folder = path.join(scratch, "public");
    // The prepare step gets no target, so that it cannot write there.
    const { snapshot, trackedFiles, publicFiles, paths } = plan;
    const prepared = await prepareCopy({
      snapshot,
      trackedFiles,
      publicFiles,
      paths,
      warnings: plan.warnings,
      env,
      runner,
      folder,
    });
    const warnings = [...plan.warnings, ...prepared.warnings];
    const generated = prepared.files;
    await checkAgain(target, source, env, warnings);
    const installed = await install(
      { ...plan, env, folder, generated },
      warnings,
    );
    return {
      commit: plan.snapshot.commit,
      trackedFiles: plan.trackedFiles.length,
      globs: plan.globs.map((glob) => ({
        glob,
        files: plan.matches.get(glob).length,
      })),
      publicFiles: plan.publicFiles.length,
      privateFiles: plan.trackedFiles.length - plan.publicFiles.length,
      removedFiles: installed.removedFiles,
      generatedFiles: generated,
      warnings,
    };
  } finally {
    await fs.rm(scratch, { recursive: true, force: true });
  }
}

/** Check the target and the globs, and find the public files of the commit. */
async function planCopy(source, target, env, scratch) {
  const problems = [];
  try {
    const checked = await checkTarget(target, source, env);
    problems.push(...checked.problems);
    const snapshot = await openSnapshot(source, env, scratch);
    const lists = await readGlobLists(snapshot);
    problems.push(...lists.problems);
    const listing = ["ls-files", "-z"];
    const listed = await git(source, listing, { env: snapshot.indexEnv });
    const trackedFiles = [...new Set(nulRecords(listed))];
    const matches = await matchGlobs(source, lists.globs, snapshot.indexEnv);
    const findings = emptyGlobFindings(matches, lists);
    problems.push(...findings.problems);
    if (problems.length > 0)
      throw new CopyFailure(problems, findings.warnings, false);
    const publicFiles = [...new Set([...matches.values()].flat())].sort();
    const changed = await snapshot.uncommitted(lists.globs);
    const warnings = [...findings.warnings];
    if (changed.length > 0)
      warnings.push(
        `the source has uncommitted changes in public paths: ${pathList(changed)}. The copy holds commit ${snapshot.short}.`,
      );
    return {
      snapshot,
      target: checked.root,
      trackedFiles,
      publicFiles,
      paths: copyPaths(trackedFiles, publicFiles),
      globs: lists.globs,
      matches,
      warnings,
    };
  } catch (error) {
    if (error instanceof CopyFailure) throw error;
    throw new CopyFailure([...problems, errorMessage(error)], [], false);
  }
}

/**
 * Write the public files of the commit into the temporary folder, and
 * generate and check the root files there. Cargo and npm see the public files
 * only. A failure here leaves the target unchanged.
 */
async function prepareCopy(copy) {
  try {
    await fs.mkdir(copy.folder);
    await checkoutFiles(copy.snapshot, copy.folder, copy.publicFiles);
    const root = await generateRootFiles(copy);
    const warnings = [...copy.warnings, ...root.warnings];
    if (root.problems.length > 0)
      throw new CopyFailure(root.problems, warnings, false);
    return root;
  } catch (error) {
    if (error instanceof CopyFailure) throw error;
    throw new CopyFailure([errorMessage(error)], copy.warnings, false);
  }
}

/**
 * Check the target again directly before the install, after Cargo and npm
 * ran, so that a file that appeared meanwhile stops the copy before any write.
 */
async function checkAgain(target, source, env, warnings) {
  let problems;
  try {
    problems = (await checkTarget(target, source, env)).problems;
  } catch (error) {
    problems = [errorMessage(error)];
  }
  if (problems.length > 0) throw new CopyFailure(problems, warnings, false);
}

/**
 * Install the checked copy into the target. A failure before the clear step
 * of the install succeeds leaves the target unchanged. A later failure can
 * leave it partly written.
 */
async function install(copy, warnings) {
  const progress = { written: false };
  let installed;
  try {
    installed = await installCopy(copy, progress);
  } catch (error) {
    throw new CopyFailure([errorMessage(error)], warnings, progress.written);
  }
  if (installed.problems.length > 0)
    throw new CopyFailure(installed.problems, warnings, true);
  return installed;
}
