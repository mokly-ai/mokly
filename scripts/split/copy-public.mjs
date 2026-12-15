/**
 * Write the public copy of the commit `HEAD` of this repository into a Git
 * work tree and stage it:
 *
 *   node scripts/split/copy-public.mjs TARGET [--verbose]
 *
 * The source is the repository that holds this script, not the current
 * folder. The exit status is 0 when the copy is staged, and 1 on a failure.
 */
import path from "node:path";
import { parseArgs } from "node:util";

import { runProcess, splitEnvironment } from "./processes.mjs";
import { CopyFailure, copyPublicPaths } from "./public-copy.mjs";

const USAGE = "usage: node scripts/split/copy-public.mjs TARGET [--verbose]";
const SOURCE = path.resolve(import.meta.dirname, "../..");

function print(line) {
  console.log(`copy-public: ${line}`);
}

function warn(line) {
  console.error(`copy-public: warning: ${line}`);
}

function fail(line) {
  console.error(`copy-public: error: ${line.replaceAll("\n", "\n  ")}`);
  process.exitCode = 1;
}

function readArguments() {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { verbose: { type: "boolean", default: false } },
    });
    if (positionals.length === 1)
      return { target: path.resolve(positionals[0]), verbose: values.verbose };
  } catch (error) {
    fail(error.message);
  }
  fail(USAGE);
  return undefined;
}

async function main() {
  const options = readArguments();
  if (options === undefined) return;
  const env = splitEnvironment(process.env);
  const runner = (tool, args, cwd) => runProcess(tool, args, { cwd, env });
  try {
    const report = await copyPublicPaths({
      source: SOURCE,
      target: options.target,
      runner,
    });
    if (options.verbose)
      for (const { glob, files } of report.globs)
        print(`the glob ${glob} matches ${files} files`);
    for (const warning of report.warnings) warn(warning);
    print(`source ${SOURCE} at commit ${report.commit}`);
    print(`target ${options.target}`);
    print(
      `${report.trackedFiles} files in that commit, ${report.globs.length} globs`,
    );
    print(
      `${report.publicFiles} public files copied, ${report.privateFiles} private files left out`,
    );
    print(`${report.removedFiles} tracked files of the target removed first`);
    print(
      `${report.generatedFiles.length} root files generated: ${report.generatedFiles.join(", ")}`,
    );
    print("the copy is staged in the target; commit it there");
  } catch (error) {
    if (!(error instanceof CopyFailure)) {
      fail(
        error instanceof Error ? (error.stack ?? error.message) : String(error),
      );
      return;
    }
    for (const warning of error.warnings) warn(warning);
    for (const problem of error.problems) fail(problem);
    fail(
      error.written
        ? "the target can be partly written. Fix each problem, and copy into a fresh clone."
        : "the target is unchanged. Fix each problem, and run the copy again.",
    );
  }
}

await main();
