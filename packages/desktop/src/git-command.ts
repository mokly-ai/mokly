import {
  execFile,
  type ExecFileOptionsWithStringEncoding,
} from "node:child_process";
import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { delimiter, sep } from "node:path";
import { promisify } from "node:util";

import { absolutePathEntries } from "./login-path.js";

// Keep the repository overrides in sync with mokly-git/src/system_command.rs.
const repositoryOverrides = [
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

async function findGit(entries: string[]): Promise<string> {
  for (const entry of entries) {
    // Preserve the PATH entry, including any symlink followed by "..".
    const executable = entry.endsWith(sep)
      ? entry + "git"
      : entry + sep + "git";
    try {
      if ((await stat(executable)).isFile()) {
        await access(executable, constants.X_OK);
        return executable;
      }
    } catch {
      // Try the next absolute entry.
    }
  }
  throw Object.assign(new Error("spawn git ENOENT"), { code: "ENOENT" });
}

type Execute = (
  executable: string,
  args: string[],
  options: ExecFileOptionsWithStringEncoding,
) => Promise<{ stdout: string }>;

/** Run a Git read without local program lookup, monitor hooks or transport. */
export function createGitCommand(
  environment: NodeJS.ProcessEnv,
  loginPath: () => Promise<string | undefined>,
  execute: Execute = promisify(execFile),
) {
  return async (cwd: string, args: string[]): Promise<string> => {
    const entries = absolutePathEntries(await loginPath());
    const executable = await findGit(entries);
    const env: NodeJS.ProcessEnv = {
      ...environment,
      PATH: entries.join(delimiter),
      LC_ALL: "C",
      GIT_NO_LAZY_FETCH: "1",
      // A nonempty allowlist with no protocol names.
      GIT_ALLOW_PROTOCOL: ":",
    };
    for (const variable of repositoryOverrides) delete env[variable];
    const { stdout } = await execute(
      executable,
      ["-c", "core.fsmonitor=false", ...args],
      {
        cwd,
        env,
        encoding: "utf8",
        timeout: 10_000,
        maxBuffer: 8 * 1024 * 1024,
        killSignal: "SIGKILL",
      },
    );
    return stdout;
  };
}
