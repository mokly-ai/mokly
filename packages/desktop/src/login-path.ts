import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { userInfo } from "node:os";
import { basename, delimiter, isAbsolute } from "node:path";

interface LoginPathDependencies {
  environment: NodeJS.ProcessEnv;
  shell(): string | null;
  marker(): string;
  run(shell: string, args: string[], argv0: string): Promise<string>;
  warn(error: unknown): void;
}

export function absolutePathEntries(path: string | undefined): string[] {
  return path?.split(delimiter).filter(isAbsolute) ?? [];
}

/** Resolve the login shell's PATH lazily and share the read among all callers. */
export function createLoginPath(dependencies: LoginPathDependencies) {
  let reading: Promise<string | undefined> | undefined;
  async function read() {
    const { environment } = dependencies;
    const shell = dependencies.shell() || environment.SHELL || "/bin/sh";
    const marker = dependencies.marker();
    const begin = `__MOKLY_PATH_START_${marker}__`;
    const end = `__MOKLY_PATH_END_${marker}__`;
    try {
      const command = `/bin/sh -c 'set -f; IFS=; printf %s%s%s ${begin} $PATH ${end}'`;
      const output = await dependencies.run(
        shell,
        ["-i", "-c", command],
        "-" + basename(shell),
      );
      const start = output.indexOf(begin);
      const finish = output.indexOf(end, start + begin.length);
      if (start !== -1 && finish !== -1) {
        const path = output.slice(start + begin.length, finish);
        if (absolutePathEntries(path).length > 0) return path;
      }
    } catch {
      // Shell startup can fail before the markers reach stdout.
    }
    dependencies.warn({ code: "LOGIN_PATH_UNAVAILABLE" });
    return environment.PATH;
  }
  return () => (reading ??= read());
}

function loginShell(): string | null {
  try {
    return userInfo().shell;
  } catch {
    return null;
  }
}

function runShell(
  shell: string,
  args: string[],
  argv0: string,
  env: NodeJS.ProcessEnv,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(shell, args, {
      argv0,
      detached: true,
      env,
      stdio: ["ignore", "pipe", "ignore"],
    });
    let output = "";
    const stop = () => {
      child.kill("SIGKILL");
      child.stdout.destroy();
      reject(new Error("Login shell did not return its PATH"));
    };
    const timeout = setTimeout(stop, 10_000);
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      output += chunk;
      if (output.length > 1024 * 1024) stop();
    });
    child.stdout.on("error", reject);
    child.on("error", reject);
    child.once("close", (code) => {
      clearTimeout(timeout);
      if (code === 0) resolve(output);
      else reject(new Error("Login shell failed"));
    });
  });
}

export function systemLoginPath(
  environment: NodeJS.ProcessEnv,
  warn: LoginPathDependencies["warn"],
  shell = loginShell,
) {
  return createLoginPath({
    environment,
    shell,
    marker: randomUUID,
    run: (file, args, argv0) => runShell(file, args, argv0, environment),
    warn,
  });
}
