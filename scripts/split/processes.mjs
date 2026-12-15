import { spawn } from "node:child_process";

import { childEnvironment } from "../verification/child-environment.mjs";

/** The variables that make Git read a pathspec as literal text or change its case rules. */
const PATHSPEC_VARIABLES = [
  "GIT_LITERAL_PATHSPECS",
  "GIT_GLOB_PATHSPECS",
  "GIT_NOGLOB_PATHSPECS",
  "GIT_ICASE_PATHSPECS",
];

/**
 * The environment of the Git, Cargo, and npm children of the copy. It holds no
 * variable that points Git at another repository or changes how Git reads a
 * pathspec, so that each Git command reads the folder that it runs in. Git
 * takes no optional lock, so `git status` never rewrites an index.
 */
export function splitEnvironment(environment) {
  const clean = childEnvironment(environment);
  for (const key of PATHSPEC_VARIABLES) delete clean[key];
  return { ...clean, GIT_OPTIONAL_LOCKS: "0" };
}

/**
 * Run a command in a folder with its input on standard input. Resolve its exit
 * status and its output; reject only when the command cannot start.
 */
export function runProcess(command, args, { cwd, env, input = "" }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env });
    const stdout = [];
    const stderr = [];
    child.stdout.on("data", (chunk) => stdout.push(chunk));
    child.stderr.on("data", (chunk) => stderr.push(chunk));
    child.on("error", reject);
    child.on("close", (status, signal) =>
      resolve({
        status: status ?? 128,
        signal,
        stdout: Buffer.concat(stdout).toString("utf8"),
        stderr: Buffer.concat(stderr).toString("utf8"),
      }),
    );
    // A command that exits before it reads its input closes the pipe. Its
    // exit status then reports the failure, so the pipe error adds nothing.
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

/**
 * Run Git in a folder and resolve its standard output. Reject with the command
 * and the standard error of Git when Git fails.
 */
export async function git(cwd, args, { env, input } = {}) {
  const result = await runProcess("git", args, { cwd, env, input });
  if (result.status === 0) return result.stdout;
  throw new Error(
    `${commandText("git", args)} failed in ${cwd}: ${lastLines(result.stderr)}`,
  );
}

/** The records of NUL-terminated Git output, such as `git ls-files -z`. */
export function nulRecords(output) {
  const records = output.split("\0");
  records.pop();
  return records;
}

/**
 * The paths of `git status --porcelain -z` output. A rename or a copy also
 * names its old path in the next record, which this skips.
 */
export function statusPaths(output) {
  const records = nulRecords(output);
  const paths = [];
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    paths.push(record.slice(3));
    if (record[0] === "R" || record[0] === "C") index += 1;
  }
  return paths;
}

/** A command line for a message, shortened when it is long. */
export function commandText(command, args) {
  const text = [command, ...args].join(" ");
  return text.length > 160 ? `${text.slice(0, 157)}...` : text;
}

/** The message of a thrown value, for a problem of the copy. */
export function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

/** The last lines of the output of a failed command, for a message. */
export function lastLines(output, count = 12) {
  const lines = output.trim().split("\n");
  const tail = lines.slice(-count).join("\n");
  return tail || "(no output)";
}
