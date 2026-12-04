import { rmSync } from "node:fs";

import { test as base } from "@playwright/test";
import type { ElectronApplication } from "@playwright/test";

import { printKeptProfile } from "./electron-output";
import { launch, profileDirectory } from "./shell";

/** One Electron profile and the launches of the shell that use it. */
export interface ProfileRun {
  /** The profile directory that each launch of the run uses. */
  readonly profile: string;
  /** Launch the shell with the profile. The run closes the launch at its end. */
  open(): Promise<ElectronApplication>;
}

/** A run of `profile`, and the step that ends it, as `settle` says. */
function startRun(profile: string): {
  run: ProfileRun;
  end(passed: boolean): Promise<void>;
} {
  const launched: ElectronApplication[] = [];
  return {
    run: {
      profile,
      open: () =>
        launch(profile, (electron) => {
          launched.push(electron);
        }),
    },
    end: (passed) => settle(profile, launched, passed),
  };
}

/**
 * End a run. A failed run prints where its profile stays before it closes
 * any launch, so that a hung close cannot hide the evidence. Then each launch
 * closes, and a launch that the run closed before stays closed. A passed run
 * whose launches all closed removes its profile. A failed close keeps the
 * profile and throws an error that names each failure.
 */
async function settle(
  profile: string,
  launched: readonly ElectronApplication[],
  passed: boolean,
): Promise<void> {
  if (!passed) printKeptProfile(profile);
  const failures: string[] = [];
  for (const electron of launched) {
    try {
      await electron.close();
    } catch (error) {
      failures.push(String(error));
    }
  }
  if (failures.length === 0) {
    if (passed) rmSync(profile, { recursive: true, force: true });
    return;
  }
  if (passed) printKeptProfile(profile);
  throw new Error(`Electron did not close: ${failures.join("; ")}`);
}

/**
 * Run `checks` with the launches of `profile` outside a test, such as in the
 * global setup, and end the run as `settle` says. The error of the checks
 * stays the error of the call, and a close error after it is printed.
 */
export async function withProfile(
  profile: string,
  checks: (run: ProfileRun) => Promise<void>,
): Promise<void> {
  const { run, end } = startRun(profile);
  let failure: { error: unknown } | undefined;
  try {
    await checks(run);
  } catch (error) {
    failure = { error };
  }
  try {
    await end(failure === undefined);
  } catch (error) {
    if (!failure) throw error;
    console.error(String(error));
  }
  if (failure) throw failure.error;
}

/**
 * The desktop smoke test, whose `shell` fixture owns one run of a new
 * profile. The teardown reads the result of the test, so that it also keeps
 * the profile of a test that timed out, and it ends the run as `settle` says.
 */
export const test = base.extend<{ shell: ProfileRun }>({
  // Playwright requires the fixture argument to be a destructuring pattern,
  // even when nothing is used; the lint rule is disabled here for that reason.
  // eslint-disable-next-line no-empty-pattern
  shell: async ({}, use, testInfo) => {
    const { run, end } = startRun(profileDirectory("profile"));
    await use(run);
    await end(testInfo.status === testInfo.expectedStatus);
  },
});
