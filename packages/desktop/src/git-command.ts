import {
  execFile,
  type ExecFileOptionsWithStringEncoding,
} from "node:child_process";
import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { delimiter, isAbsolute, sep } from "node:path";
import { promisify } from "node:util";

import { absolutePathEntries } from "./login-path.js";

const configPaths = [
  "HOME",
  "XDG_CONFIG_HOME",
  "GIT_CONFIG_GLOBAL",
  "GIT_CONFIG_SYSTEM",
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
      PATH: entries.join(delimiter),
      LC_ALL: "C",
      GIT_NO_LAZY_FETCH: "1",
      // A nonempty allowlist with no protocol names.
      GIT_ALLOW_PROTOCOL: ":",
    };
    for (const variable of configPaths) {
      const value = environment[variable];
      if (value !== undefined && isAbsolute(value)) env[variable] = value;
    }
    if (environment.GIT_CONFIG_NOSYSTEM !== undefined)
      env.GIT_CONFIG_NOSYSTEM = environment.GIT_CONFIG_NOSYSTEM;
    // The Linux loader accepts both colons and semicolons as separators.
    const libraries = absolutePathEntries(
      environment.LD_LIBRARY_PATH?.replaceAll(";", delimiter),
    );
    if (libraries.length > 0) env.LD_LIBRARY_PATH = libraries.join(delimiter);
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
