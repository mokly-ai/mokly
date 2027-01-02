import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { logical } from "./path-scope.js";
import { readWorkingFile } from "./working-tree-reads.js";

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
  if (!names) return false;
  // A later change of the rules can change the answer.
  ruleFiles(root, file).forEach(readWorkingFile);
  return !names.has(logical(root, file));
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

/** The files of the repository that can tell Git to ignore `file`. */
export function ruleFiles(root: string, file: string): string[] {
  const folders = logical(root, path.dirname(file)).split("/").filter(Boolean);
  return [
    excludeFile(root),
    ...[...folders.keys(), folders.length].map((count) =>
      path.join(root, ...folders.slice(0, count), ".gitignore"),
    ),
  ];
}

const excludes = new Map<string, string>();

/** A linked worktree shares the file of the main one. */
function excludeFile(root: string): string {
  let file = excludes.get(root);
  if (file === undefined) {
    const name = git(root, ["rev-parse", "--git-path", "info/exclude"]);
    file = path.resolve(root, name?.trimEnd() || ".git/info/exclude");
    excludes.set(root, file);
  }
  return file;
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
