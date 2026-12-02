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
 * The switches and the environment that make every Chromium process of this
 * launch write its log to one file, from the process start. The `--vmodule`
 * patterns add verbose lines for the GPU, the display compositor, the
 * compositor, and the browser copy path, so the log can name a GPU process
 * exit or a lost context. The path goes in ELECTRON_LOG_FILE, because every
 * process reads it and Chromium does not pass `--log-file` to its child
 * processes. Each launch gets its own file, so a second launch of one profile
 * does not mix its lines with the first.
 */
export function chromiumLog(profile: string): {
  args: string[];
  env: { ELECTRON_LOG_FILE: string };
} {
  launches += 1;
  const file = join(profile, `chromium-${process.pid}-${launches}.log`);
  return {
    args: [
      "--enable-logging=file",
      "--vmodule=*/gpu/*=1,*/viz/*=1,*/compositor/*=1,delegated_frame_host=1,render_widget_host_impl=1",
    ],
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
