import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { logical } from "./path-scope.js";

/** The variables that select another checkout than the one of the folder. */
const checkout = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_COMMON_DIR",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_NAMESPACE",
  "GIT_PREFIX",
  "GIT_SHALLOW_FILE",
  "GIT_GRAFT_FILE",
  "GIT_REPLACE_REF_BASE",
  "GIT_NO_REPLACE_OBJECTS",
  "GIT_IMPLICIT_WORK_TREE",
];
/** The files at each asked path that a commit can have, or nothing without a repository. */
const lists = new Map<string, ReadonlySet<string> | undefined>();
const readRuleFiles = new Set<string>();

/**
 * Whether no commit of the repository at `root` can have `file`: Git ignores it, or only a
 * nested checkout or a submodule has it. With `folder`, one answer of Git serves each file there.
 */
export function uncommittable(
  root: string,
  file: string,
  folder = file,
): boolean {
  if (!lists.has(folder)) lists.set(folder, committable(root, folder));
  const names = lists.get(folder);
  if (!names || names.has(logical(root, file))) return false;
  readRules(root, path.dirname(file));
  return true;
}

function committable(
  root: string,
  file: string,
): ReadonlySet<string> | undefined {
  const names = git(root, [
    "--literal-pathspecs",
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
    "--",
    logical(root, file) || ".",
  ]);
  if (names !== undefined) return new Set(names.split("\0"));
  // Git refuses a path in a submodule.
  const repository = git(root, ["rev-parse", "--show-toplevel"]) !== undefined;
  return repository ? new Set() : undefined;
}

/** Read the rules, because a later change of them can change the answer. */
function readRules(root: string, folder: string): void {
  const parts = logical(root, folder).split("/").filter(Boolean);
  for (const file of [
    path.join(root, ".git/info/exclude"),
    ...[...parts.keys(), parts.length].map((count) =>
      path.join(root, ...parts.slice(0, count), ".gitignore"),
    ),
  ]) {
    if (readRuleFiles.has(file)) continue;
    readRuleFiles.add(file);
    if (fs.existsSync(file)) fs.readFileSync(file);
  }
}

function git(folder: string, args: string[]): string | undefined {
  const env: NodeJS.ProcessEnv = { ...process.env, GIT_NO_LAZY_FETCH: "1" };
  for (const name of checkout) delete env[name];
  // As in the core, an entry of the branch cannot give the program.
  for (const name of Object.keys(env).filter((name) => /^path$/i.test(name)))
    env[name] = env[name]!.split(path.delimiter)
      .filter((folder) => path.isAbsolute(folder))
      .join(path.delimiter);
  const { status, stdout } = spawnSync(
    "git",
    ["-C", folder, "-c", "core.fsmonitor=false", ...args],
    {
      // Windows looks for the program in the working directory first.
      cwd: fileURLToPath(new URL(".", import.meta.url)),
      encoding: "utf8",
      env,
      maxBuffer: Infinity,
      windowsHide: true,
    },
  );
  return status === 0 ? stdout : undefined;
}
