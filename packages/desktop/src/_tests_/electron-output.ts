import { readFileSync } from "node:fs";
import { join } from "node:path";

import type {
  BrowserContext,
  ElectronApplication,
  Page,
} from "@playwright/test";

const logFiles = new WeakMap<BrowserContext, string>();
let launches = 0;

/**
 * Enable level 1 verbose Chromium logging from process start.
 * A failed capture prints this log, so it can show a GPU process exit or a lost context.
 * Set ELECTRON_LOG_FILE so every process can read the path.
 * Chromium omits --log-file from the Linux zygote switches.
 * Each launch gets its own file so launches of one profile keep separate logs.
 */
export function chromiumLog(profile: string): {
  args: string[];
  env: { ELECTRON_LOG_FILE: string };
} {
  launches += 1;
  const file = join(profile, `chromium-${process.pid}-${launches}.log`);
  return {
    args: ["--enable-logging=file", "--v=1"],
    env: { ELECTRON_LOG_FILE: file },
  };
}

/** Remember the log file of a launched application for its windows. */
export function keepLog(electron: ElectronApplication, file: string): void {
  logFiles.set(electron.context(), file);
}

/** Read all lines of the page's Chromium log or explain why it is unavailable. */
function readChromiumLog(page: Page): string[] {
  const file = logFiles.get(page.context());
  if (!file)
    return ["The page is not an Electron window, so it has no Chromium log."];
  try {
    const lines = readFileSync(file, "utf8").split("\n");
    if (lines.at(-1) === "") lines.pop();
    return [`Chromium log ${file} (${lines.length} lines):`, ...lines];
  } catch (error) {
    return [`The Chromium log ${file} could not be read: ${String(error)}`];
  }
}

/** Print the capture error and the full Chromium log for the launch. */
export function printCaptureFailure(
  page: Page,
  name: string,
  error: unknown,
): void {
  const message = error instanceof Error ? error.message : String(error);
  console.error(
    [`Screenshot "${name}" failed: ${message}`, ...readChromiumLog(page)].join(
      "\n",
    ),
  );
}
