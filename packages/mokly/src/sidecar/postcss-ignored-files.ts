import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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
const answers = new Map<string, boolean>();

/**
 * Whether no commit of the repository at `root` can have `file`: Git ignores it, or it is in a
 * nested checkout or a submodule. Git also gives the file with the rule, which the caller reads
 * as an input.
 */
export function uncommittable(root: string, file: string): boolean {
  let answer = answers.get(file);
  if (answer === undefined)
    answers.set(file, (answer = nested(root, file) || ignored(root, file)));
  return answer;
}

function nested(root: string, file: string): boolean {
  const args = ["rev-parse", "--path-format=absolute", "--show-toplevel"];
  const top = (folder: string) => git(folder, args)?.trim();
  const own = top(path.dirname(file));
  return !!own && own !== top(root);
}

function ignored(root: string, file: string): boolean {
  const args = ["check-ignore", "--verbose", "-z", "--stdin"];
  const [source, , pattern] = git(root, args, file)?.split("\0") ?? [];
  if (!source || !pattern || pattern.startsWith("!")) return false;
  const rules = path.resolve(root, source);
  // A later change of the rules can change the answer.
  if (fs.existsSync(rules)) fs.readFileSync(rules);
  return true;
}

function git(
  folder: string,
  args: string[],
  input?: string,
): string | undefined {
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
      windowsHide: true,
      ...(input !== undefined && { input }),
    },
  );
  return status === 0 ? stdout : undefined;
}
