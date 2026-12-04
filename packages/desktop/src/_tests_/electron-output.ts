import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import type {
  BrowserContext,
  ElectronApplication,
  Page,
} from "@playwright/test";

import { frameRecordErrors } from "./frame-record";

/** How many of the last lines of a log or a record a failure prints. */
const printedLines = 200;

const logFiles = new WeakMap<BrowserContext, string>();
let launches = 0;

/**
 * The files that one launch writes into its profile: the Chromium log and
 * the frame record of `frame-record.ts`. The switches make Chromium write
 * its own log, such as a GPU process exit or a lost context, to the log
 * file from the process start. Each launch gets its own files, so a second
 * launch of one profile does not mix its lines with the first.
 */
export function launchOutput(profile: string): {
  args: string[];
  frames: string;
  log: string;
} {
  launches += 1;
  const name = `${process.pid}-${launches}`;
  const log = join(profile, `chromium-${name}.log`);
  return {
    args: ["--enable-logging=file", `--log-file=${log}`],
    frames: join(profile, `frames-${name}.jsonl`),
    log,
  };
}

/** Remember the log file of a launched application for its windows. */
export function keepLog(electron: ElectronApplication, file: string): void {
  logFiles.set(electron.context(), file);
}

/** The last lines of a file, or why they could not be read. */
function lastLines(file: string, kind: string): string[] {
  try {
    const lines = readFileSync(file, "utf8").trimEnd().split("\n");
    const tail = lines.slice(-printedLines);
    return [`Last ${tail.length} lines of the ${kind} ${file}:`, ...tail];
  } catch (error) {
    return [`The ${kind} ${file} could not be read: ${String(error)}`];
  }
}

/** The last lines of the page's Chromium log, or why there are none. */
function logTail(page: Page): string[] {
  const file = logFiles.get(page.context());
  if (!file)
    return ["The page is not an Electron window, so it has no Chromium log."];
  return lastLines(file, "Chromium log");
}

/** Print the Chromium log of the page's application and the capture error. */
export function printCaptureFailure(
  page: Page,
  name: string,
  error: unknown,
): void {
  const message = error instanceof Error ? error.message : String(error);
  console.error(
    [`Screenshot "${name}" failed: ${message}`, ...logTail(page)].join("\n"),
  );
}

/**
 * Print where the profile of a failed run stays, the Chromium log and the
 * frame record of each of its launches, the first error of each record that
 * misses lines, and the last lines of each frame record. It never throws, so
 * the failure of the run stays the error.
 */
export function printKeptProfile(profile: string): void {
  let files: string[];
  try {
    files = readdirSync(profile)
      .filter((name) => /^(?:chromium-.+\.log|frames-.+\.jsonl)$/.test(name))
      .sort()
      .map((name) => join(profile, name));
  } catch (error) {
    console.error(
      `The run failed. Its profile ${profile} could not be read: ${String(error)}`,
    );
    return;
  }
  const recordErrors = [...frameRecordErrors()]
    .filter(([file]) => dirname(file) === profile)
    .map(([file, error]) => `The frame record ${file} misses lines: ${error}`);
  console.error(
    [
      `The run failed, so its Electron profile stays at ${profile}.`,
      "It holds the Chromium log and the frame record of each launch:",
      ...files.map((file) => `  ${file}`),
      ...recordErrors,
      ...files
        .filter((file) => file.endsWith(".jsonl"))
        .flatMap((file) => lastLines(file, "frame record")),
    ].join("\n"),
  );
}
