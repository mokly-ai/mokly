import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

/** The FATAL line that the browser writes when it gets no `--no-sandbox`. */
export const NO_SANDBOX_LINE = "[0:0:0/0:FATAL:probe] No usable sandbox!";

/** `value` as one word of a POSIX shell. */
function shellWord(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

/**
 * A browser whose sandbox never starts: a script in its own temporary folder
 * that writes `NO_SANDBOX_LINE` to standard error and exits 1, unless
 * `--no-sandbox` is among its arguments. With that switch, it runs the real
 * browser with the same arguments. The script names the real browser by its
 * path, because the server gives each browser a cleared environment.
 */
export class UnsandboxedBrowser {
  /** The path of the script, the value of `MOKLY_BROWSER`. */
  readonly program: string;
  readonly #folder: string;

  private constructor(folder: string) {
    this.#folder = folder;
    this.program = path.join(folder, "browser");
  }

  /** Write the script that runs `real` only without its sandbox. */
  static async write(real: string): Promise<UnsandboxedBrowser> {
    const folder = await mkdtemp(path.join(tmpdir(), "mokly-mcp-wrapper-"));
    const browser = new UnsandboxedBrowser(folder);
    const script = [
      "#!/bin/sh",
      'for argument in "$@"; do',
      '  if [ "$argument" = --no-sandbox ]; then',
      `    exec ${shellWord(real)} "$@"`,
      "  fi",
      "done",
      `echo ${shellWord(NO_SANDBOX_LINE)} >&2`,
      "exit 1",
      "",
    ];
    await writeFile(browser.program, script.join("\n"));
    await chmod(browser.program, 0o755);
    return browser;
  }

  /** Delete the folder of the script. */
  async remove(): Promise<void> {
    await rm(this.#folder, { recursive: true, force: true });
  }
}
